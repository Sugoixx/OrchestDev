/**
 * ServiceKey Model — Notaly
 *
 * Manages API service keys for machine-to-machine access (CI/CD, n8n, etc.).
 * Keys are hashed (SHA-256) at rest — the plain key is only shown once at creation.
 */
import mongoose, { Schema, Document } from 'mongoose';

export type ServiceKeyStatus = 'active' | 'revoked';

export interface IServiceKey extends Document {
  name: string;
  keyHash: string;
  keyPrefix: string;       // first 4 chars for display (e.g. "Fne0")
  status: ServiceKeyStatus;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const serviceKeySchema = new Schema<IServiceKey>({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  keyHash: { type: String, required: true, unique: true },
  keyPrefix: { type: String, required: true },
  status: { type: String, enum: ['active', 'revoked'], default: 'active' },
  lastUsedAt: { type: Date, default: null },
}, { timestamps: true });

serviceKeySchema.index({ status: 1 });
serviceKeySchema.index({ keyHash: 1 });

export default mongoose.model<IServiceKey>('ServiceKey', serviceKeySchema);
