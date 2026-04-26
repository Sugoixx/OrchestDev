import mongoose, { Schema, Document } from 'mongoose';

export type AIJobType = 'idea_deploy' | 'coach_review' | 'ai_chat' | 'idea_suggest' | 'daily_plan_generate' | 'weekly_plan_generate' | 'habit_suggest' | 'note_reformulate' | 'idea_reformulate' | 'weekly_review' | 'motivation_boost' | 'habit_optimizer' | 'goal_decomposition' | 'voice_transcription' | 'dream_generate' | 'habit_reminder' | 'streak_protector' | 'morning_briefing' | 'evening_summary' | 'coach_checkin' | 'coach_continuous' | 'meal_suggest' | 'meal_plan' | 'meal_plan_generate' | 'meal_shopping_list' | 'coach_client_summary';
export type AIJobStatus = 'queued' | 'running' | 'batch_pending' | 'completed' | 'failed' | 'cancelled';
export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

export interface IJobStep {
  name: string;
  label: string;
  status: StepStatus;
  startedAt?: Date;
  completedAt?: Date;
  output?: string;
}

export interface IDeployResult {
  originalIdea: string;
  aiAnalysis: string;
  structured: {
    summary: string;
    tasks: Array<{ title: string; priority: 'high' | 'medium' | 'low' }>;
    nextSteps: string[];
    estimatedTime?: string;
    tags?: string[];
    potentialRisks?: string[];
  };
}

export interface ICoachResult {
  title: string;
  message: string;
  weeklyPercentage: number;
  totalCompleted: number;
  totalGoal: number;
}

export interface IPlanResult {
  blocks: Array<{
    startTime: string;
    endTime?: string | null;
    title: string;
    description?: string;
    color?: string;
    done?: boolean;
  }>;
}

export interface IWeeklyPlanResult {
  daysGenerated: number;
  totalBlocksAdded: number;
  totalBlocksSkipped: number;
}

export type AIMode = 'realtime' | 'batch';

export interface IAIJob extends Document {
  userId: mongoose.Types.ObjectId;
  type: AIJobType;
  sourceId?: mongoose.Types.ObjectId;
  status: AIJobStatus;
  steps: IJobStep[];
  result?: IDeployResult | ICoachResult | IPlanResult | IWeeklyPlanResult;
  error?: string;
  tokens?: { input: number; output: number; cacheCreationInput?: number; cacheReadInput?: number; reasoning?: number };
  cost?: { inputCostUSD: number; outputCostUSD: number; totalCostUSD: number };
  creditsDeducted?: number;
  aiModel?: string;
  mode?: AIMode;
  batchId?: string;
  metadata?: Record<string, unknown>;
  conversationId?: string;
  rawInput?: { system: string; user: string };
  rawOutput?: string;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  workerDetails?: {
    provider?: string;
    processing?: number;
    succeeded?: number;
    errored?: number;
    canceled?: number;
    expired?: number;
    checkedAt?: Date;
  };
  origin?: 'user' | 'cron';
}

const jobStepSchema = new Schema<IJobStep>(
  {
    name: { type: String, required: true },
    label: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'running', 'completed', 'failed', 'skipped'],
      default: 'pending',
    },
    startedAt: Date,
    completedAt: Date,
    output: String,
  },
  { _id: false },
);

const aiJobSchema = new Schema<IAIJob>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['idea_deploy', 'coach_review', 'ai_chat', 'idea_suggest', 'daily_plan_generate', 'habit_suggest', 'note_reformulate', 'idea_reformulate', 'weekly_review', 'motivation_boost', 'habit_optimizer', 'goal_decomposition', 'voice_transcription', 'dream_generate', 'habit_reminder', 'streak_protector', 'morning_briefing', 'evening_summary', 'coach_checkin', 'coach_continuous', 'meal_suggest', 'meal_plan', 'meal_plan_generate', 'meal_shopping_list', 'coach_client_summary'], required: true },
    sourceId: { type: Schema.Types.ObjectId },
    status: {
      type: String,
      enum: ['queued', 'running', 'batch_pending', 'completed', 'failed', 'cancelled'],
    },
    steps: { type: [jobStepSchema], default: [] },
    result: { type: Schema.Types.Mixed, default: null },
    error: String,
    tokens: {
      input: { type: Number, default: 0 },
      output: { type: Number, default: 0 },
      cacheCreationInput: { type: Number, default: 0 },
      cacheReadInput: { type: Number, default: 0 },
      reasoning: { type: Number, default: 0 },
    },
    cost: {
      inputCostUSD: { type: Number, default: 0 },
      outputCostUSD: { type: Number, default: 0 },
      totalCostUSD: { type: Number, default: 0 },
    },
    creditsDeducted: { type: Number, default: 0 },
    aiModel: { type: String, default: null },
    mode: { type: String, enum: ['realtime', 'batch'] },
    batchId: { type: String, default: null },
    conversationId: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: null },
    rawInput: {
      system: { type: String, default: null },
      user: { type: String, default: null },
    },
    rawOutput: { type: String, default: null },
    startedAt: Date,
    completedAt: Date,
    workerDetails: {
      provider: String,
      processing: { type: Number, default: 0 },
      succeeded: { type: Number, default: 0 },
      errored: { type: Number, default: 0 },
      canceled: { type: Number, default: 0 },
      expired: { type: Number, default: 0 },
      checkedAt: Date,
    },
    origin: { type: String, enum: ['user', 'cron'], default: 'user' },
  },
  { timestamps: true },
);

aiJobSchema.index({ userId: 1, createdAt: -1 });
aiJobSchema.index({ sourceId: 1 });
// Budget aggregation indexes (global monthly + per-user daily)
aiJobSchema.index({ type: 1, status: 1, completedAt: -1 });
aiJobSchema.index({ type: 1, userId: 1, status: 1, completedAt: -1 });
// Batch polling lookup
aiJobSchema.index({ batchId: 1 }, { sparse: true });
// Batch dedup guard: fast lookup for active batch jobs per user+type
aiJobSchema.index({ userId: 1, type: 1, mode: 1, status: 1 }, { name: 'batch_dedup_idx' });

export default mongoose.model<IAIJob>('AIJob', aiJobSchema);
