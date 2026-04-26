import mongoose, { Schema, Document } from 'mongoose';

export interface ITrustedDevice extends Document {
  user_id: string;
  fingerprint: string;
  device_name: string;
  trusted_until: Date;
  last_seen_at: Date;
  ip: string;
  created_at: Date;
}

const trustedDeviceSchema = new Schema<ITrustedDevice>(
  {
    user_id: { type: String, required: true, index: true },
    fingerprint: { type: String, required: true },
    device_name: { type: String, required: true },
    trusted_until: { type: Date, required: true, index: true },
    last_seen_at: { type: Date, default: Date.now },
    ip: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } },
);

trustedDeviceSchema.index({ user_id: 1, fingerprint: 1 }, { unique: true });
trustedDeviceSchema.index({ trusted_until: 1 }, { expireAfterSeconds: 0 });

const TrustedDevice = mongoose.model<ITrustedDevice>('TrustedDevice', trustedDeviceSchema);
export default TrustedDevice;
