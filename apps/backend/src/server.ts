import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { InMemoryJobStore } from './services/job-store.js';
import { InMemoryQueue } from './services/queue.js';
import { WorkerRunner } from './services/worker-runner.js';
import { EventBus } from './services/event-bus.js';
import { createJob } from './domain/job.js';

const PORT = Number(process.env.PORT) || 4311;
const store = new InMemoryJobStore();
const queue = new InMemoryQueue();
const bus = new EventBus();
const runner = new WorkerRunner({ store, bus });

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

async function readBody(request: IncomingMessage) {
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

  if (request.method === 'GET' && url.pathname === '/health') {
    return sendJson(response, 200, { ok: true });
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

  if (request.method === 'POST' && url.pathname === '/webhooks/github') {
    const rawBody = await readBody(request);
    const payload = rawBody ? safeJson(rawBody) : {};
    // TODO: verify GitHub signature
    const repository = payload.repository as { full_name?: string } | undefined;
    const trigger = { trigger: 'github_push', repo: repository?.full_name || 'unknown' };
    const job = await createAndQueueJob({ ...trigger, payload });
    return sendJson(response, 202, { job });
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
