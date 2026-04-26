import { Schema, model, Document } from 'mongoose';

export interface IFileLock {
  id: string;
  jobId: string;
  filePath: string;
  lockedByAgent: string;
  lockedAt: Date;
  expiresAt?: Date;
  reason?: string;
  status: 'active' | 'released' | 'expired' | 'force_released';
}

const FileLockSchema = new Schema<IFileLock>(
  {
    id: { type: String, required: true, unique: true },
    jobId: { type: String, required: true, index: true },
    filePath: { type: String, required: true, index: true },
    lockedByAgent: { type: String, required: true },
    lockedAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, default: null },
    reason: { type: String, default: null },
    status: {
      type: String,
      required: true,
      enum: ['active', 'released', 'expired', 'force_released'],
      default: 'active'
    }
  },
  { timestamps: true }
);

// Compound index to prevent duplicate active locks on same file
FileLockSchema.index({ filePath: 1, status: 1 }, { unique: false });

// TTL index for auto-expiry (background cleaner still needed for active locks)
FileLockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, sparse: true });

export const FileLockModel = model<IFileLock>('FileLock', FileLockSchema);
