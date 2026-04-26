import mongoose, { Schema, Document } from 'mongoose';

export type MarketAssetClass = 'crypto' | 'stock';

export interface IMarketAsset extends Document {
  symbol: string;
  name: string;
  assetClass: MarketAssetClass;
  providerIds: {
    coingecko?: string;
    binance?: string;
  };
  active: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const marketAssetSchema = new Schema<IMarketAsset>({
  symbol: { type: String, required: true, uppercase: true, trim: true, unique: true },
  name: { type: String, required: true, trim: true },
  assetClass: { type: String, enum: ['crypto', 'stock'], default: 'crypto', index: true },
  providerIds: {
    coingecko: { type: String, default: '' },
    binance: { type: String, default: '' },
  },
  active: { type: Boolean, default: true, index: true },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true });

marketAssetSchema.index({ active: 1, sortOrder: 1 });

export default mongoose.model<IMarketAsset>('MarketAsset', marketAssetSchema, 'market_assets');
