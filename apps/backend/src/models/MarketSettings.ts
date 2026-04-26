import mongoose, { Schema, Document } from 'mongoose';

export interface IMarketSettings extends Document {
  userId: mongoose.Types.ObjectId;
  trackedSymbols: string[];
  provider: 'coingecko' | 'binance';
  alertThreshold: number;
  alertCooldownHours: number;
  telegramEnabled: boolean;
  modelPreference: string;
  createdAt: Date;
  updatedAt: Date;
}

const marketSettingsSchema = new Schema<IMarketSettings>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  trackedSymbols: { type: [String], default: ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'AVAX', 'LINK', 'DOGE'] },
  provider: { type: String, enum: ['coingecko', 'binance'], default: 'coingecko' },
  alertThreshold: { type: Number, default: 75, min: 1, max: 100 },
  alertCooldownHours: { type: Number, default: 6, min: 1, max: 72 },
  telegramEnabled: { type: Boolean, default: true },
  modelPreference: { type: String, default: 'openrouter/free' },
}, { timestamps: true });

export default mongoose.model<IMarketSettings>('MarketSettings', marketSettingsSchema, 'market_settings');
