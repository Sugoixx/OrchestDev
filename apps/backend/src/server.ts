import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { InMemoryJobStore } from './services/job-store.js';
import { InMemoryQueue } from './services/queue.js';
import { MongoJobStore } from './services/MongoJobStore.js';
import { BullMQQueue, type QueueHealth } from './services/BullMQQueue.js';
import { WorkerRunner } from './services/worker-runner.js';
import { EventBus } from './services/event-bus.js';
import { createJob } from './domain/job.js';
import { connectDB } from './config/database.js';
import { InMemoryAgentRunStore } from './services/InMemoryAgentRunStore.js';
import { MongoAgentRunStore } from './services/MongoAgentRunStore.js';
import { AgentRunService } from './services/agent-run.service.js';
import { InMemoryFileLockStore } from './services/InMemoryFileLockStore.js';
import { MongoFileLockStore } from './services/MongoFileLockStore.js';
import { FileLockService } from './services/file-lock.service.js';

const PORT = Number(process.env.PORT) || 4311;

async function startServer() {
  const bus = new EventBus();

  // Initialize job store
  let store: InMemoryJobStore | MongoJobStore;
  const useMongo = process.env.USE_MONGO !== 'false';
  if (useMongo) {
    const mongoConnected = await connectDB();
    if (mongoConnected) {
      store = new MongoJobStore();
      console.log('Using MongoJobStore');
    } else {
      store = new InMemoryJobStore();
      console.log('MongoDB unavailable, using InMemoryJobStore fallback');
    }
  } else {
    store = new InMemoryJobStore();
    console.log('Using InMemoryJobStore');
  }

  // Initialize agent run store & file lock store
  let agentRunStore: InMemoryAgentRunStore | MongoAgentRunStore;
  let fileLockStore: InMemoryFileLockStore | MongoFileLockStore;
  if (useMongo) {
    agentRunStore = new MongoAgentRunStore();
    fileLockStore = new MongoFileLockStore();
    console.log('Using MongoAgentRunStore + MongoFileLockStore');
  } else {
    agentRunStore = new InMemoryAgentRunStore();
    fileLockStore = new InMemoryFileLockStore();
    console.log('Using InMemoryAgentRunStore + InMemoryFileLockStore');
  }
  const agentRunService = new AgentRunService(agentRunStore);
  const fileLockService = new FileLockService(fileLockStore, store);

  // Initialize queue
  let queue: InMemoryQueue | BullMQQueue;
  const useBullMQ = process.env.USE_BULLMQ === 'true';
  if (useBullMQ) {
    queue = new BullMQQueue();
    console.log('Using BullMQQueue');
  } else {
    queue = new InMemoryQueue();
    console.log('Using InMemoryQueue');
  }
  const bullMQQueue = queue instanceof BullMQQueue ? queue : null;

  const runner = new WorkerRunner({ store, bus, agentRunService, fileLockService });
  queue.registerProcessor((job: { id: string; [key: string]: unknown }) => runner.run(job));

  function sendJson(response: ServerResponse, status: number, body: unknown) {
    response.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-GitHub-Event,X-Hub-Signature-256'
    });
    response.end(JSON.stringify(body));
  }

  async function readBody(request: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  async function createAndQueueJob({
    trigger,
    repo,
    payload
  }: {
    trigger: string;
    repo: string;
    payload: Record<string, unknown>;
  }) {
    const job = await store.create(createJob({ trigger, repo, payload }));
    bus.publish({ jobId: job.id, event: job.events[0], job });
    await queue.enqueue(job);
    return job;
  }

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url || '/', 'http://' + (request.headers.host || 'localhost'));

    if (request.method === 'OPTIONS') {
      return sendJson(response, 204, {});
    }

    // Health checks
    if (request.method === 'GET' && url.pathname === '/health') {
      const redisHealth = bullMQQueue ? bullMQQueue.health : { ready: true, connected: false };
      return sendJson(response, 200, { ok: true, redis: redisHealth });
    }

    if (request.method === 'GET' && url.pathname === '/health/redis') {
      if (!bullMQQueue) {
        return sendJson(response, 503, { error: 'BullMQ not enabled', ready: false });
      }
      const health = bullMQQueue.health;
      const status = health.connected ? 200 : 503;
      return sendJson(response, status, health);
    }

    if (request.method === 'GET' && url.pathname === '/events') {
      return bus.subscribe(response);
    }

    if (request.method === 'GET' && url.pathname === '/jobs') {
      const jobs = await store.list();
      return sendJson(response, 200, { jobs });
    }

    if (request.method === 'GET' && url.pathname.startsWith('/jobs/')) {
      const id = url.pathname.split('/')[2];
      const job = await store.get(id);
      return job
        ? sendJson(response, 200, { job })
        : sendJson(response, 404, { error: 'Job not found' });
    }

    if (request.method === 'POST' && url.pathname === '/jobs/run-task') {
      const rawBody = await readBody(request);
      const payload = rawBody ? safeJson(rawBody) : {};
      const job = await createAndQueueJob({
        trigger:
          typeof payload.trigger === 'string' && payload.trigger.trim()
            ? payload.trigger.trim()
            : 'manual_dashboard_action',
        repo: typeof payload.repo === 'string' && payload.repo.trim() ? payload.repo.trim() : 'local',
        payload
      });
      return sendJson(response, 202, { job });
    }

    if (request.method === 'POST' && url.pathname.startsWith('/jobs/') && url.pathname.endsWith('/cancel')) {
      const id = url.pathname.split('/')[2];
      const job = await store.get(id);
      if (!job) {
        return sendJson(response, 404, { error: 'Job not found' });
      }
      await store.update(id, { cancelRequested: true });
      return sendJson(response, 200, { cancelled: true });
    }

    if (request.method === 'POST' && url.pathname === '/webhooks/github') {
      const rawBody = await readBody(request);
      const payload = rawBody ? safeJson(rawBody) : {};
      const repository = payload.repository as { full_name?: string } | undefined;
      const trigger = { trigger: 'github_push', repo: repository?.full_name || 'unknown' };
      const job = await createAndQueueJob({ ...trigger, payload });
      return sendJson(response, 202, { job });
    }

    // Agent runs (manual implementation)
    if (request.method === 'GET' && url.pathname.startsWith('/api/agent-runs')) {
      const urlParts = url.pathname.split('/').filter(Boolean);
      if (urlParts.length === 3 && urlParts[0] === 'api' && urlParts[1] === 'agent-runs') {
        const agentRunId = urlParts[2];
        const run = await agentRunService.get(agentRunId);
        if (!run) {
          return sendJson(response, 404, { error: 'Agent run not found' });
        }
        return sendJson(response, 200, { agentRun: run });
      }
      // List by jobId query
      const searchParams = url.searchParams;
      const jobId = searchParams.get('jobId');
      if (jobId) {
        const runs = await agentRunService.getByJob(jobId);
        return sendJson(response, 200, { agentRuns: runs });
      }
      return sendJson(response, 200, { agentRuns: [] });
    }

    // File locks (manual implementation)
    if (request.method === 'GET' && url.pathname.startsWith('/api/locks')) {
      const parts = url.pathname.split('/').filter(Boolean); // ['api','locks',...]
      if (parts.length >= 3 && parts[1] === 'locks') {
        const sub = parts[2];
        if (sub === 'job' && parts[3]) {
          const locks = await fileLockService.getJobLocks(parts[3]);
          return sendJson(response, 200, { locks });
        }
        if (sub === 'file' && parts[3]) {
          const active = url.searchParams.get('active') === 'true';
          const locks = await fileLockService.getFileLocks(parts[3], active);
          return sendJson(response, 200, { locks });
        }
      }
      return sendJson(response, 404, { error: 'Lock endpoint not found' });
    }

     if (request.method === 'POST' && url.pathname.startsWith('/api/locks')) {
       const body = await readBody(request);
       const data = body ? safeJson(body) : {};

       if (url.pathname === '/api/locks/acquire') {
         const jobId = data.jobId as string | undefined;
         const filePath = data.filePath as string | undefined;
         const agent = data.agent as string | undefined;
         const reason = data.reason as string | undefined;
         const ttlMinutes = data.ttlMinutes as number | undefined;
         if (!jobId || !filePath || !agent) {
           return sendJson(response, 400, { error: 'jobId, filePath, and agent are required' });
         }
         const lock = await fileLockService.acquireLock({ jobId, filePath, agent, reason, ttlMinutes });
         if (!lock) {
           const validation = await fileLockService.validateLocks(jobId, [filePath]);
           return resJsonConflict(response, validation);
         }
         return sendJson(response, 201, { lock });
       }

       if (url.pathname === '/api/locks/release') {
         const jobId = data.jobId as string | undefined;
         const filePath = data.filePath as string | undefined;
         const reason = data.reason as string | undefined;
         if (!jobId) {
           return sendJson(response, 400, { error: 'jobId is required' });
         }
         const count = await fileLockService.releaseLock(jobId, filePath, reason);
         return sendJson(response, 200, { released: count });
       }

       if (url.pathname === '/api/locks/clean-stale') {
         const olderThanMinutes = data.olderThanMinutes as number | undefined;
         const count = await fileLockService.cleanStaleLocks(olderThanMinutes);
         return sendJson(response, 200, { cleaned: count });
       }

       return sendJson(response, 404, { error: 'Lock endpoint not found' });
     }

    return sendJson(response, 404, { error: 'Not found' });
  });

  server.listen(PORT, () => {
    console.log('Orchestrator backend listening on http://localhost:' + PORT);
  });

  function safeJson(rawBody: string): Record<string, unknown> {
    try {
      return JSON.parse(rawBody);
    } catch {
      return {};
    }
  }

  function resJsonConflict(response: ServerResponse, validation: { valid: boolean; lockedBy?: string }) {
    if (!validation.valid && validation.lockedBy) {
      response.writeHead(409, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      response.end(JSON.stringify({ error: 'File locked by another agent', lockedBy: validation.lockedBy }));
    } else {
      response.writeHead(409, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      response.end(JSON.stringify({ error: 'File already locked' }));
    }
  }
}

startServer();
