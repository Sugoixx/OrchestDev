import mongoose, { Schema, Document } from 'mongoose';
import type { ActivityLog } from './activity-log.types.js';

export interface IActivityLog extends ActivityLog, Document {}

const activityLogSchema = new Schema<IActivityLog>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  userName: { type: String, required: true },
  userRole: { type: String, required: true },
  action: { type: String, required: true, index: true },
  resourceType: { type: String, required: true, index: true },
  resourceId: { type: String },
  details: { type: Schema.Types.Mixed, default: {} },
  timestamp: { type: Date, default: Date.now, index: true },
  ipAddress: { type: String },
  status: { type: String, enum: ['success', 'error'], default: 'success' },
  errorMessage: { type: String },
}, {
  timestamps: false,
  collection: 'activity_logs',
}); // We use timestamp field directly

// Indexes for efficient querying
activityLogSchema.index({ userId: 1, timestamp: -1 });
activityLogSchema.index({ resourceType: 1, action: 1 });
activityLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }); // 90 days TTL

export default mongoose.model<IActivityLog>('ActivityLog', activityLogSchema);
