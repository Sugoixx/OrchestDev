import type { IAgentRun } from '../domain/agentRun.js';

export interface AgentRunStore {
  create(run: IAgentRun): Promise<IAgentRun>;
  get(id: string): Promise<IAgentRun | null>;
  listByJob(jobId: string): Promise<IAgentRun[]>;
  update(id: string, patch: Partial<IAgentRun>): Promise<IAgentRun | null>;
  listRecent(limit?: number): Promise<IAgentRun[]>;
}
