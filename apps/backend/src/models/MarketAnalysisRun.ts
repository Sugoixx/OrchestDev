import mongoose, { Schema, Document } from 'mongoose';

export type MarketAnalysisRunStatus = 'running' | 'completed' | 'failed';

export interface IMarketAnalysisRun extends Document {
  userId: mongoose.Types.ObjectId;
  status: MarketAnalysisRunStatus;
  symbols: string[];
  provider: string;
  requestedBy: 'user' | 'cron';
  resultCount: number;
  alertCount: number;
  durationMs: number;
  agentStatus: Record<string, unknown>;
  error?: string;
  startedAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const marketAnalysisRunSchema = new Schema<IMarketAnalysisRun>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: ['running', 'completed', 'failed'], default: 'running', index: true },
  symbols: { type: [String], default: [] },
  provider: { type: String, default: 'coingecko' },
  requestedBy: { type: String, enum: ['user', 'cron'], default: 'user' },
  resultCount: { type: Number, default: 0 },
  alertCount: { type: Number, default: 0 },
  durationMs: { type: Number, default: 0 },
  agentStatus: { type: Schema.Types.Mixed, default: {} },
  error: { type: String },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
}, { timestamps: true });

marketAnalysisRunSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model<IMarketAnalysisRun>('MarketAnalysisRun', marketAnalysisRunSchema, 'market_analysis_runs');
