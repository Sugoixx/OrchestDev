import crypto from 'node:crypto';

export type AgentType = 'repository_scanner' | 'backlog_parser' | 'planner' | 'coder' | 'test_agent' | 'reviewer' | 'fixer' | 'debate_judge' | 'git' | 'orchestrator';
export type ModelTier = 'free' | 'normal' | 'premium';
export type AgentRunStatus = 'running' | 'success' | 'failed' | 'timeout' | 'skipped';

export interface IAgentRun {
  id: string;
  jobId: string;
  agentType: AgentType;
  modelProvider?: string | null;
  modelName?: string | null;
  modelTier: ModelTier;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  durationMs: number;
  status: AgentRunStatus;
  prompt?: string | null;
  response?: string | null;
  errorMessage?: string | null;
  startedAt: Date;
  completedAt?: Date;
  metadata?: Record<string, unknown>;
}

export function createAgentRun(params: {
  jobId: string;
  agentType: AgentType;
  modelTier?: ModelTier;
  modelProvider?: string | null;
  modelName?: string | null;
  metadata?: Record<string, unknown>;
}): IAgentRun {
  const now = new Date();
  return {
    id: crypto.randomUUID(),
    jobId: params.jobId,
    agentType: params.agentType,
    modelProvider: params.modelProvider ?? null,
    modelName: params.modelName ?? null,
    modelTier: params.modelTier || 'normal',
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    durationMs: 0,
    status: 'running',
    startedAt: now,
    metadata: params.metadata || {},
  };
}

export function completeAgentRun(run: IAgentRun, params: {
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  durationMs?: number;
  status?: AgentRunStatus;
  response?: string;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}): IAgentRun {
  const completedAt = new Date();
  const durationMs = params.durationMs ?? (completedAt.getTime() - run.startedAt.getTime());

  return {
    ...run,
    inputTokens: params.inputTokens ?? run.inputTokens,
    outputTokens: params.outputTokens ?? run.outputTokens,
    costUsd: params.costUsd ?? run.costUsd,
    durationMs,
    status: params.status || 'success',
    response: params.response ?? run.response,
    errorMessage: params.errorMessage ?? run.errorMessage,
    completedAt,
    metadata: params.metadata ? { ...run.metadata, ...params.metadata } : run.metadata,
  };
}

export function updateAgentRunTokens(run: IAgentRun, inputTokens: number, outputTokens: number, costUsd: number): IAgentRun {
  return {
    ...run,
    inputTokens,
    outputTokens,
    costUsd,
  };
}

export function failAgentRun(run: IAgentRun, errorMessage: string): IAgentRun {
  return completeAgentRun(run, {
    status: 'failed',
    errorMessage,
  });
}
