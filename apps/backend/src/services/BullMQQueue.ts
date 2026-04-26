import Queue, { Job as BullJob, Worker } from "bullmq";
import { ConnectionOptions } from "bullmq";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";
const QUEUE_NAME = process.env.QUEUE_NAME || "orchestrator-jobs";

// Parse Redis URL to connection options
function parseRedisUrl(url: string): ConnectionOptions {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname || "localhost",
      port: parseInt(parsed.port || "6379"),
      ...(parsed.password && { password: parsed.password }),
      maxRetriesPerRequest: 3,
      retryDelayOnFailover: 100,
      enableOfflineQueue: false,
    };
  } catch {
    return { host: "localhost", port: 6379, maxRetriesPerRequest: 3 };
  }
}

// Connection instance reused across queue/worker
let sharedConnection: ConnectionOptions | null = null;

function getSharedConnection(): ConnectionOptions {
  if (!sharedConnection) {
    sharedConnection = parseRedisUrl(REDIS_URL);
  }
  return sharedConnection;
}

export interface QueueHealth {
  ready: boolean;
  connected: boolean;
  waiting: number;
  active: number;
  failed: number;
  completed: number;
  delayed: number;
  error?: string;
}

export class BullMQQueue {
  #queue?: Queue;
  #worker?: Worker;
  #processor?: (job: { id: string; [key: string]: unknown }) => Promise<void>;
  #useRedis = true;
  #health: QueueHealth = {
    ready: false,
    connected: false,
    waiting: 0,
    active: 0,
    failed: 0,
    completed: 0,
    delayed: 0,
  };

  constructor() {
    try {
      const connection = getSharedConnection();
      this.#queue = new Queue(QUEUE_NAME, {
        connection,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 2000, factor: 2 },
          removeOnComplete: { age: 86400 },
          removeOnFail: { age: 604800 },
        },
      });
      this.#health.ready = true;
      this.#health.connected = true;
      console.log(`BullMQ queue connected: ${QUEUE_NAME} @ ${REDIS_URL}`);
    } catch (err) {
      console.warn("Redis not available, using in-memory fallback", err);
      this.#useRedis = false;
    }
  }

  get health(): QueueHealth {
    if (this.#useRedis && this.#queue) {
      this.#health.waiting = this.#queue.getWaitingCount();
      this.#health.active = this.#queue.getActiveCount();
      this.#health.failed = this.#queue.getFailedCount();
      this.#health.completed = this.#queue.getCompletedCount();
      this.#health.delayed = this.#queue.getDelayedCount();
    }
    return { ...this.#health };
  }

  registerProcessor(processor: (job: { id: string; [key: string]: unknown }) => Promise<void>) {
    this.#processor = processor;

    if (this.#useRedis && this.#queue) {
      this.#worker = new Worker(
        QUEUE_NAME,
        async (bullJob: BullJob) => {
          if (this.#processor) {
            await this.#processor(bullJob.data);
          }
        },
        {
          connection: getSharedConnection(),
          concurrency: 1,
          settings: {
            stalledInterval: 30000,
          },
        }
      );

      this.#worker.on("ready", () => {
        console.log("BullMQ worker ready");
        this.#health.ready = true;
      });

      this.#worker.on("failed", async (job, err) => {
        console.error(`Job ${job?.id} failed:`, err?.message || err);
        this.#health.failed = this.#queue ? await this.#queue.getFailedCount() : 0;
      });

      this.#worker.on("completed", async (job) => {
        console.log(`Job ${job?.id} completed`);
        this.#health.completed = this.#queue ? await this.#queue.getCompletedCount() : 0;
      });

      this.#worker.on("error", (err) => {
        console.error("BullMQ worker error:", err);
        this.#health.error = err?.message || String(err);
      });

      this.#worker.on("stalled", (jobId) => {
        console.warn(`Job ${jobId} stalled`);
      });
    }
  }

  async enqueue(job: any) {
    if (this.#useRedis && this.#queue) {
      try {
        await this.#queue.add(job.id, job, {
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
        });
      } catch (err) {
        console.error("Failed to enqueue to Redis, fallback in-memory", err);
        this.#fallbackEnqueue(job);
      }
    } else {
      this.#fallbackEnqueue(job);
    }
  }

  async #fallbackEnqueue(job: { id: string; [key: string]: unknown }) {
    setTimeout(() => {
      if (this.#processor) {
        this.#processor(job).catch((err) =>
          console.error(`In-memory job ${job.id} failed:`, err)
        );
      }
    }, 0);
  }

  async close() {
    if (this.#worker) await this.#worker.close();
    if (this.#queue) await this.#queue.close();
  }

  async pause() {
    if (this.#worker) await this.#worker.pause();
  }

  async resume() {
    if (this.#worker) await this.#worker.resume();
  }
}
