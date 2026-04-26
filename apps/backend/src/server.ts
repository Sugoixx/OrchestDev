import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
config({ path: join(__dirname, "../../.env") });

import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { MongoJobStore } from "./services/MongoJobStore.js";
import { InMemoryJobStore } from "./services/job-store.js";
import { MongoRepositoryStore } from "./services/MongoRepositoryStore.js";
import { InMemoryRepositoryStore } from "./services/repository-store.js";
import { MongoGitHubWebhookDeliveryStore } from "./services/MongoGitHubWebhookDeliveryStore.js";
import { InMemoryGitHubWebhookDeliveryStore } from "./services/github-webhook-store.js";
import { InMemoryQueue } from "./services/queue.js";
import { BullMQQueue } from "./services/BullMQQueue.js";
import { WorkerRunner } from "./services/worker-runner.js";
import { EventBus } from "./services/event-bus.js";
import { createJob } from "./domain/job.js";
import { repositoryJobPayload, type RepositoryConfigInput } from "./domain/repository.js";
import {
  deliveryIdFromHeaders,
  parseGitHubTrigger,
  sanitizeGitHubPayload,
  verifyGitHubSignature
} from "./services/github-webhook.js";
import mongoose from "mongoose";

const MONGO_URL = process.env.MONGO_URL || "mongodb://localhost:27017/orchestdev";
let useMongo = true;

// MongoDB connection with in-memory fallback
async function connectDB() {
  try {
    await mongoose.connect(MONGO_URL);
    console.log(`MongoDB connected: ${MONGO_URL}`);
  } catch (err) {
    console.warn("MongoDB not available, using in-memory fallback", err);
    useMongo = false;
  }
}

const queue = process.env.USE_BULLMQ === "true" ? new BullMQQueue() : new InMemoryQueue();
const bus = new EventBus();
let store: MongoJobStore | InMemoryJobStore;
let repositoryStore: MongoRepositoryStore | InMemoryRepositoryStore;
let webhookDeliveryStore: MongoGitHubWebhookDeliveryStore | InMemoryGitHubWebhookDeliveryStore;
let runner: WorkerRunner;

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-GitHub-Event,X-Hub-Signature-256"
  });
  response.end(JSON.stringify(body));
}

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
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

async function resolveManualJobTarget(payload: Record<string, unknown>) {
  if (typeof payload.repositoryId !== "string" || payload.repositoryId.trim() === "") {
    return {
      repo: typeof payload.repo === "string" && payload.repo.trim() ? payload.repo.trim() : "local",
      payload
    };
  }

  const repository = await repositoryStore.get(String(payload.repositoryId));
  if (!repository) {
    return null;
  }

  return {
    repo: repository.repoUrl,
    payload: repositoryJobPayload(repository, payload)
  };
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  if (request.method === "OPTIONS") {
    return sendJson(response, 204, {});
  }

  if (request.method === "GET" && url.pathname === "/health") {
    return sendJson(response, 200, { ok: true, mongo: mongoose.connection.readyState === 1 });
  }

  if (request.method === "GET" && url.pathname === "/events") {
    return bus.subscribe(response);
  }

  if (request.method === "GET" && url.pathname === "/jobs") {
    const jobs = await store.list();
    return sendJson(response, 200, { jobs });
  }

  if (request.method === "GET" && url.pathname === "/repositories") {
    const repositories = await repositoryStore.list();
    return sendJson(response, 200, { repositories });
  }

  if (request.method === "POST" && url.pathname === "/repositories") {
    const rawBody = await readBody(request);
    const payload = rawBody ? safeJson(rawBody) : {};

    try {
      const repository = await repositoryStore.create(payload as unknown as RepositoryConfigInput);
      return sendJson(response, 201, { repository });
    } catch (error) {
      return sendJson(response, 400, {
        error: error instanceof Error ? error.message : "Invalid repository config"
      });
    }
  }

  if (request.method === "GET" && url.pathname.startsWith("/jobs/")) {
    const id = url.pathname.split("/")[2];
    const job = await store.get(id);
    return job
      ? sendJson(response, 200, { job })
      : sendJson(response, 404, { error: "Job not found" });
  }

  if (request.method === "POST" && url.pathname === "/jobs/run-task") {
    const rawBody = await readBody(request);
    const payload = rawBody ? safeJson(rawBody) : {};
    const target = await resolveManualJobTarget(payload);
    if (!target) {
      return sendJson(response, 404, { error: "Repository config not found" });
    }

    const job = await createAndQueueJob({
      trigger:
        typeof payload.trigger === "string" && payload.trigger.trim()
          ? payload.trigger.trim()
          : "manual_dashboard_action",
      repo: target.repo,
      payload: target.payload
    });
    return sendJson(response, 202, { job });
  }

  if (request.method === "POST" && url.pathname === "/webhooks/github") {
    const rawBody = await readBody(request);
    const signature = headerValue(request.headers["x-hub-signature-256"]);
    const verified = verifyGitHubSignature({
      secret: process.env.GITHUB_WEBHOOK_SECRET || "",
      body: rawBody,
      signature
    });

    if (!verified) {
      return sendJson(response, 401, { error: "Invalid GitHub signature" });
    }

    const payload = rawBody ? safeJson(rawBody) : {};
    const trigger = parseGitHubTrigger(request.headers, payload);
    const sanitizedPayload = sanitizeGitHubPayload(payload);
    const eventType = headerValue(request.headers["x-github-event"]) || "unknown";
    const deliveryId = deliveryIdFromHeaders(request.headers, rawBody);
    const recorded = await webhookDeliveryStore.record({
      deliveryId,
      eventType,
      repository: trigger.repo || "unknown",
      trigger: trigger.trigger,
      payload: sanitizedPayload
    });

    if (recorded.duplicate) {
      return sendJson(response, 200, {
        duplicate: true,
        delivery: recorded.delivery
      });
    }

    const job = await createAndQueueJob({
      trigger: trigger.trigger,
      repo: trigger.repo || "unknown",
      payload: {
        ...sanitizedPayload,
        changedFiles: trigger.changedFiles,
        githubDeliveryId: deliveryId
      }
    });
    return sendJson(response, 202, { job, delivery: recorded.delivery });
  }

  return sendJson(response, 404, { error: "Not found" });
});

const port = Number(process.env.PORT) || 4311;
async function start() {
  await connectDB();
  store = useMongo ? new MongoJobStore() : new InMemoryJobStore();
  repositoryStore = useMongo ? new MongoRepositoryStore() : new InMemoryRepositoryStore();
  webhookDeliveryStore = useMongo
    ? new MongoGitHubWebhookDeliveryStore()
    : new InMemoryGitHubWebhookDeliveryStore();
  runner = new WorkerRunner({ store, bus });
  queue.registerProcessor(async (job: { id: string; [key: string]: unknown }) => {
    await runner.run(job);
  });

  server.listen(port, () => {
    console.log(`Orchestrator backend listening on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start orchestrator backend", error);
  process.exitCode = 1;
});

function safeJson(rawBody: string): Record<string, unknown> {
  try {
    return JSON.parse(rawBody);
  } catch {
    return {};
  }
}

function headerValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
