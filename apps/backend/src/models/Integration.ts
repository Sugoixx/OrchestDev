import mongoose, { Schema, Document } from 'mongoose';

export const INTEGRATION_PROVIDERS = [
  'google_calendar',
  'apple_calendar',
  'todoist',
  'ticktick',
  'apple_health',
  'google_fit',
  'zapier',
  'make',
] as const;

export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number];

export interface IIntegration extends Document {
  userId: mongoose.Types.ObjectId;
  provider: IntegrationProvider;
  status: 'connected' | 'disconnected' | 'error' | 'expired';
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: Date | null;
  config: Record<string, unknown>;
  lastSyncAt: Date | null;
  lastSyncError: string | null;
  syncEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const integrationSchema = new Schema<IIntegration>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  provider: { type: String, enum: INTEGRATION_PROVIDERS, required: true },
  status: { type: String, enum: ['connected', 'disconnected', 'error', 'expired'], default: 'disconnected' },
  accessToken: { type: String, default: '' },
  refreshToken: { type: String, default: '' },
  tokenExpiresAt: { type: Date, default: null },
  config: { type: Schema.Types.Mixed, default: {} },
  lastSyncAt: { type: Date, default: null },
  lastSyncError: { type: String, default: null },
  syncEnabled: { type: Boolean, default: true },
}, { timestamps: true });

integrationSchema.index({ userId: 1, provider: 1 }, { unique: true });
integrationSchema.index({ status: 1, tokenExpiresAt: 1 });

export default mongoose.model<IIntegration>('Integration', integrationSchema);
