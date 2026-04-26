/**
 * StoreAsset Model — Notaly
 *
 * Metadata for uploaded store assets (screenshots, icons, feature graphics).
 * Files are stored on disk in server/uploads/store-assets/.
 */
import mongoose, { Schema, Document } from 'mongoose';

export type AssetType = 'screenshot' | 'icon' | 'feature_graphic' | 'promo_video';
export type AssetPlatform = 'android' | 'ios' | 'both';

export interface IStoreAsset extends Document {
  type: AssetType;
  platform: AssetPlatform;
  device: string;
  filename: string;
  originalName: string;
  path: string;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  order: number;
  caption: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const storeAssetSchema = new Schema<IStoreAsset>({
  type: { type: String, enum: ['screenshot', 'icon', 'feature_graphic', 'promo_video'], required: true },
  platform: { type: String, enum: ['android', 'ios', 'both'], required: true },
  device: { type: String, default: 'phone' },
  filename: { type: String, required: true },
  originalName: { type: String, required: true },
  path: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  width: { type: Number, default: 0 },
  height: { type: Number, default: 0 },
  order: { type: Number, default: 0 },
  caption: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

storeAssetSchema.index({ platform: 1, type: 1 });
storeAssetSchema.index({ order: 1 });

export default mongoose.model<IStoreAsset>('StoreAsset', storeAssetSchema);
