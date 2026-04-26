import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
config({ path: join(__dirname, "../../.env") });

import http from "node:http";
import { MongoJobStore } from "./services/MongoJobStore.js";
import { InMemoryJobStore } from "./services/job-store.js";
import { InMemoryQueue } from "./services/queue.js";
import { BullMQQueue } from "./services/BullMQQueue.js";
import { WorkerRunner } from "./services/worker-runner.js";
import { EventBus } from "./services/event-bus.js";
import { createJob } from "./domain/job.js";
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

const store = useMongo ? new MongoJobStore() : new InMemoryJobStore();
const queue = process.env.USE_BULLMQ === "true" ? new BullMQQueue() : new InMemoryQueue();
const bus = new EventBus();
const runner = new WorkerRunner({ store, bus });

queue.registerProcessor((job) => runner.run(job));

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-GitHub-Event,X-Hub-Signature-256"
  });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function createAndQueueJob({ trigger, repo, payload }) {
  const job = await store.create(createJob({ trigger, repo, payload }));
  bus.publish({ jobId: job.id, event: job.events[0], job });
  await queue.enqueue(job);
  return job;
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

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

  if (request.method === "GET" && url.pathname.startsWith("/jobs/")) {
    const id = url.pathname.split("/")[2];
    const job = await store.get(id);
    return job
      ? sendJson(response, 200, { job })
      : sendJson(response, 404, { error: "Job not found" });
  }

  if (request.method === "POST" && url.pathname === "/jobs/run-task") {
    const rawBody = await readBody(request);
    const payload = rawBody ? JSON.parse(rawBody) : {};
    const job = await createAndQueueJob({
      trigger: payload.trigger || "manual_dashboard_action",
      repo: payload.repo || "local",
      payload
    });
    return sendJson(response, 202, { job });
  }

  if (request.method === "POST" && url.pathname === "/webhooks/github") {
    const rawBody = await readBody(request);
    const payload = rawBody ? JSON.parse(rawBody) : {};
    // TODO: verify GitHub signature
    const trigger = { trigger: "github_push", repo: payload.repository?.full_name || "unknown" };
    const job = await createAndQueueJob({ ...trigger, payload });
    return sendJson(response, 202, { job });
  }

  return sendJson(response, 404, { error: "Not found" });
});

const port = Number(process.env.PORT) || 4311;
server.listen(port, async () => {
  await connectDB();
  console.log(`Orchestrator backend listening on http://localhost:${port}`);
});

function safeJson(rawBody) {
  try {
    return JSON.parse(rawBody);
  } catch {
    return {};
  }
}
