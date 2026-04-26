import mongoose, { Schema, Document } from 'mongoose';

export type MarketAlertStatus = 'sent' | 'skipped' | 'failed';

export interface IMarketAlert extends Document {
  userId: mongoose.Types.ObjectId;
  runId?: mongoose.Types.ObjectId;
  scoreId?: mongoose.Types.ObjectId;
  symbol: string;
  score: number;
  signalLabel: string;
  price: number;
  change24h: number;
  riskLevel: string;
  reasons: string[];
  message: string;
  channel: 'telegram';
  status: MarketAlertStatus;
  error?: string;
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const marketAlertSchema = new Schema<IMarketAlert>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  runId: { type: Schema.Types.ObjectId, ref: 'MarketAnalysisRun', index: true },
  scoreId: { type: Schema.Types.ObjectId, ref: 'MarketScore' },
  symbol: { type: String, required: true, uppercase: true, trim: true, index: true },
  score: { type: Number, required: true, min: 0, max: 100 },
  signalLabel: { type: String, default: '' },
  price: { type: Number, default: 0 },
  change24h: { type: Number, default: 0 },
  riskLevel: { type: String, default: 'medium' },
  reasons: { type: [String], default: [] },
  message: { type: String, required: true },
  channel: { type: String, enum: ['telegram'], default: 'telegram' },
  status: { type: String, enum: ['sent', 'skipped', 'failed'], required: true, index: true },
  error: { type: String },
  sentAt: { type: Date, index: true },
}, { timestamps: true });

marketAlertSchema.index({ userId: 1, symbol: 1, createdAt: -1 });

export default mongoose.model<IMarketAlert>('MarketAlert', marketAlertSchema, 'market_alerts');
