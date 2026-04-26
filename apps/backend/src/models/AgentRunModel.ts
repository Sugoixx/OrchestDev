import { Schema, model, Document } from 'mongoose';

export interface IAgentRun {
  id: string;
  jobId: string;
  agentType: 'repository_scanner' | 'backlog_parser' | 'planner' | 'coder' | 'test_agent' | 'reviewer' | 'fixer' | 'debate_judge' | 'git' | 'orchestrator';
  modelProvider?: 'openai' | 'anthropic' | 'ollama' | 'local' | null;
  modelName?: string | null;
  modelTier: 'free' | 'normal' | 'premium';
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  durationMs: number;
  status: 'running' | 'success' | 'failed' | 'timeout' | 'skipped';
  prompt?: string;
  response?: string;
  errorMessage?: string;
  startedAt: Date;
  completedAt?: Date;
  metadata?: Record<string, unknown>;
  // Virtual reverse populate - not persisted directly
}

const AgentRunSchema = new Schema<IAgentRun>(
  {
    id: { type: String, required: true, unique: true },
    jobId: { type: String, required: true, index: true },
    agentType: {
      type: String,
      required: true,
      enum: [
        'repository_scanner',
        'backlog_parser',
        'planner',
        'coder',
        'test_agent',
        'reviewer',
        'fixer',
        'debate_judge',
        'git',
        'orchestrator'
      ]
    },
    modelProvider: { type: String, default: null },
    modelName: { type: String, default: null },
    modelTier: {
      type: String,
      required: true,
      enum: ['free', 'normal', 'premium'],
      default: 'normal'
    },
    inputTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
    costUsd: { type: Number, default: 0 },
    durationMs: { type: Number, default: 0 },
    status: {
      type: String,
      required: true,
      enum: ['running', 'success', 'failed', 'timeout', 'skipped'],
      default: 'running'
    },
    prompt: { type: String, default: null },
    response: { type: String, default: null },
    errorMessage: { type: String, default: null },
    startedAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} }
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// Indexes for querying
AgentRunSchema.index({ jobId: 1, startedAt: -1 });
AgentRunSchema.index({ agentType: 1, status: 1 });
AgentRunSchema.index({ modelProvider: 1, modelName: 1 });
AgentRunSchema.index({ costUsd: -1 });

export const AgentRunModel = model<IAgentRun>('AgentRun', AgentRunSchema);
