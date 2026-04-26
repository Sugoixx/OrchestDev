import type { IAgentRun, AgentType, ModelTier } from '../domain/agentRun.js';
import { createAgentRun, completeAgentRun, updateAgentRunTokens, failAgentRun } from '../domain/agentRun.js';
import type { AgentRunStore } from './agent-run-store.js';

export class AgentRunService {
  constructor(private store: AgentRunStore) {}

  async startRun(params: {
    jobId: string;
    agentType: AgentType;
    modelTier?: ModelTier;
    modelProvider?: string | null;
    modelName?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<IAgentRun> {
    const run = createAgentRun(params);
    return this.store.create(run);
  }

  async completeRun(id: string, params: {
    inputTokens?: number;
    outputTokens?: number;
    costUsd?: number;
    status?: 'running' | 'success' | 'failed' | 'timeout' | 'skipped';
    response?: string;
    errorMessage?: string;
    metadata?: Record<string, unknown>;
  }): Promise<IAgentRun | null> {
    const run = await this.store.get(id);
    if (!run) return null;

    const updated = completeAgentRun(run, {
      inputTokens: params.inputTokens,
      outputTokens: params.outputTokens,
      costUsd: params.costUsd,
      status: params.status || 'success',
      response: params.response,
      errorMessage: params.errorMessage,
      metadata: params.metadata,
    });
    return this.store.update(id, updated);
  }

  async failRun(id: string, errorMessage: string): Promise<IAgentRun | null> {
    const run = await this.store.get(id);
    if (!run) return null;
    const updated = failAgentRun(run, errorMessage);
    return this.store.update(id, updated);
  }

  async updateTokens(id: string, inputTokens: number, outputTokens: number, costUsd: number): Promise<IAgentRun | null> {
    const run = await this.store.get(id);
    if (!run) return null;
    const updated = updateAgentRunTokens(run, inputTokens, outputTokens, costUsd);
    return this.store.update(id, updated);
  }

  async getByJob(jobId: string): Promise<IAgentRun[]> {
    return this.store.listByJob(jobId);
  }

  async get(id: string): Promise<IAgentRun | null> {
    return this.store.get(id);
  }
}
