import { appendJobEvent } from "../domain/job.js";

export class InMemoryJobStore {
  #jobs = new Map();

  async create(job) {
    this.#jobs.set(job.id, job);
    return job;
  }

  async list() {
    return [...this.#jobs.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async get(id) {
    return this.#jobs.get(id) || null;
  }

  async update(id, patch) {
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

  async addEvent(id, event) {
    const job = await this.get(id);
    if (!job) {
      return null;
    }

    const updated = appendJobEvent(job, event);
    this.#jobs.set(id, updated);
    return updated;
  }
}
