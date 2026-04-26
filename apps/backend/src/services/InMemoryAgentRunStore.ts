import type { IAgentRun } from '../domain/agentRun.js';
import type { AgentRunStore } from './agent-run-store.js';

export class InMemoryAgentRunStore implements AgentRunStore {
  #runs = new Map<string, IAgentRun>();

  async create(run: IAgentRun): Promise<IAgentRun> {
    this.#runs.set(run.id, run);
    return run;
  }

  async get(id: string): Promise<IAgentRun | null> {
    return this.#runs.get(id) || null;
  }

  async update(id: string, patch: Partial<IAgentRun>): Promise<IAgentRun | null> {
    const existing = this.#runs.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch };
    this.#runs.set(id, updated);
    return updated;
  }

  async listByJob(jobId: string): Promise<IAgentRun[]> {
    return Array.from(this.#runs.values()).filter(r => r.jobId === jobId);
  }

  async listRecent(limit = 100): Promise<IAgentRun[]> {
    return Array.from(this.#runs.values())
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .slice(0, limit);
  }
}
