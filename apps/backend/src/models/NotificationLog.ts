import mongoose, { Schema, Document } from 'mongoose';

export interface INotificationLog extends Document {
  userId: mongoose.Types.ObjectId;
  userName: string;
  channel: 'push' | 'telegram' | 'messenger' | 'in-app';
  source: string; // e.g. 'notification-scheduler', 'badge-evaluator', 'ai-job', 'admin-messenger', 'coach', 'smart-coach', 'store'
  title: string;
  body: string;
  status: 'sent' | 'failed' | 'no-token';
  error?: string;
  meta?: Record<string, unknown>;
  createdAt: Date;
}

const notificationLogSchema = new Schema<INotificationLog>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  userName: { type: String, default: '' },
  channel: { type: String, enum: ['push', 'telegram', 'messenger', 'in-app'], required: true },
  source: { type: String, required: true, trim: true },
  title: { type: String, required: true, trim: true },
  body: { type: String, required: true, trim: true },
  status: { type: String, enum: ['sent', 'failed', 'no-token'], default: 'sent' },
  error: { type: String },
  meta: { type: Schema.Types.Mixed },
}, { timestamps: { createdAt: true, updatedAt: false } });

notificationLogSchema.index({ createdAt: -1 });
notificationLogSchema.index({ userId: 1, createdAt: -1 });
notificationLogSchema.index({ source: 1, createdAt: -1 });
// TTL: auto-delete logs after 30 days
notificationLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export default mongoose.model<INotificationLog>('NotificationLog', notificationLogSchema);
