import Queue, { Job as BullJob } from "bullmq";
import { Worker } from "bullmq";
import { ConnectionOptions } from "bullmq";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

// Parse Redis URL to connection options
function parseRedisUrl(url: string): ConnectionOptions {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname || "localhost",
      port: parseInt(parsed.port || "6379"),
      ...(parsed.password && { password: parsed.password })
    };
  } catch {
    return { host: "localhost", port: 6379 };
  }
}

export class BullMQQueue {
  #queue?: Queue;
  #worker?: Worker;
  #processor?: (job: { id: string; [key: string]: unknown }) => Promise<void>;
  #useRedis = true;

  constructor() {
    try {
      const connection = parseRedisUrl(REDIS_URL);
      this.#queue = new Queue("orchestrator-jobs", { connection });
      console.log(`BullMQ queue connected: ${REDIS_URL}`);
    } catch (err) {
      console.warn("Redis not available, using in-memory fallback", err);
      this.#useRedis = false;
    }
  }

  registerProcessor(processor: (job: { id: string; [key: string]: unknown }) => Promise<void>) {
    this.#processor = processor;

    if (this.#useRedis && this.#queue) {
      this.#worker = new Worker(
        "orchestrator-jobs",
        async (bullJob: BullJob) => {
          if (this.#processor) {
            await this.#processor(bullJob.data);
          }
        },
        { connection: parseRedisUrl(REDIS_URL) }
      );

      this.#worker.on("failed", (job, err) => {
        console.error(`Job ${job?.id} failed:`, err);
      });
    }
  }

  async enqueue(job: { id: string; [key: string]: unknown }) {
    if (this.#useRedis && this.#queue) {
      await this.#queue.add(job.id, job);
    } else {
      // In-memory fallback
      setTimeout(() => {
        if (this.#processor) {
          this.#processor(job);
        }
      }, 0);
    }
  }

  async close() {
    if (this.#worker) await this.#worker.close();
    if (this.#queue) await this.#queue.close();
  }
}
