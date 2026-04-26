import mongoose, { Schema, Document } from 'mongoose';

export type MarketScoreCategory = 'risk' | 'neutral' | 'interesting' | 'strong' | 'exceptional';
export type MarketRiskLevel = 'low' | 'medium' | 'high' | 'extreme';

export interface IMarketScore extends Document {
  userId: mongoose.Types.ObjectId;
  runId?: mongoose.Types.ObjectId;
  symbol: string;
  assetName: string;
  assetClass: 'crypto' | 'stock';
  provider: string;
  price: number;
  volume24h: number;
  change1h: number;
  change24h: number;
  change7d: number;
  indicators: Record<string, unknown>;
  scoringBreakdown: {
    momentum: number;
    volume: number;
    emaTrend: number;
    risk: number;
    narrative: number;
  };
  score: number;
  category: MarketScoreCategory;
  signalLabel: string;
  riskLevel: MarketRiskLevel;
  reasons: string[];
  analysis: string;
  shouldAlert: boolean;
  sourceTimestamp?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const marketScoreSchema = new Schema<IMarketScore>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  runId: { type: Schema.Types.ObjectId, ref: 'MarketAnalysisRun', index: true },
  symbol: { type: String, required: true, uppercase: true, trim: true, index: true },
  assetName: { type: String, default: '' },
  assetClass: { type: String, enum: ['crypto', 'stock'], default: 'crypto' },
  provider: { type: String, default: 'coingecko' },
  price: { type: Number, default: 0 },
  volume24h: { type: Number, default: 0 },
  change1h: { type: Number, default: 0 },
  change24h: { type: Number, default: 0 },
  change7d: { type: Number, default: 0 },
  indicators: { type: Schema.Types.Mixed, default: {} },
  scoringBreakdown: {
    momentum: { type: Number, default: 0 },
    volume: { type: Number, default: 0 },
    emaTrend: { type: Number, default: 0 },
    risk: { type: Number, default: 0 },
    narrative: { type: Number, default: 0 },
  },
  score: { type: Number, required: true, min: 0, max: 100, index: true },
  category: {
    type: String,
    enum: ['risk', 'neutral', 'interesting', 'strong', 'exceptional'],
    required: true,
    index: true,
  },
  signalLabel: { type: String, default: '' },
  riskLevel: { type: String, enum: ['low', 'medium', 'high', 'extreme'], default: 'medium', index: true },
  reasons: { type: [String], default: [] },
  analysis: { type: String, default: '' },
  shouldAlert: { type: Boolean, default: false, index: true },
  sourceTimestamp: { type: Date },
}, { timestamps: true });

marketScoreSchema.index({ userId: 1, symbol: 1, createdAt: -1 });
marketScoreSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model<IMarketScore>('MarketScore', marketScoreSchema, 'market_scores');
