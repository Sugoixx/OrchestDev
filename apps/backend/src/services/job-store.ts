import { appendJobEvent } from "../domain/job.js";

type JobRecord = {
  id: string;
  createdAt: string;
  updatedAt: string;
  events: unknown[];
  [key: string]: any;
};

export class InMemoryJobStore {
  #jobs = new Map<string, JobRecord>();

  async create(job: JobRecord) {
    this.#jobs.set(job.id, job);
    return job;
  }

  async list() {
    return [...this.#jobs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string) {
    return this.#jobs.get(id) || null;
  }

  async update(id: string, patch: Partial<JobRecord>) {
    const job = await this.get(id);
    if (!job) {
      return null;
    }

    const updated = {
      ...job,
      ...patch,
      updatedAt: new Date().toISOString()
    };
    this.#jobs.set(id, updated);
    return updated;
  }

  async addEvent(id: string, event: Record<string, unknown>) {
    const job = await this.get(id);
    if (!job) {
      return null;
    }

    const updated = appendJobEvent(job, event);
    this.#jobs.set(id, updated);
    return updated;
  }
}
