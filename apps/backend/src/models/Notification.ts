import mongoose, { Schema, Document } from 'mongoose';

export type NotificationSourceType = 'habit' | 'idea' | 'system';
export type NotificationType = 'reminder' | 'streak_protector' | 'morning_briefing' | 'evening_summary' | 'coach_continuous' | 'badge_unlocked';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  sourceType: NotificationSourceType;
  sourceId: mongoose.Types.ObjectId | null;
  sourceName: string;
  type: NotificationType;
  title: string;
  body: string;
  scheduledFor: Date | null;
  sentAt: Date;
  read: boolean;
}

const notificationSchema = new Schema<INotification>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  sourceType: { type: String, enum: ['habit', 'idea', 'system'], required: true },
  sourceId: { type: Schema.Types.ObjectId, default: null },
  sourceName: { type: String, required: true, trim: true },
  type: { type: String, enum: ['reminder', 'streak_protector', 'morning_briefing', 'evening_summary', 'coach_continuous', 'badge_unlocked'], required: true },
  title: { type: String, required: true, trim: true },
  body: { type: String, required: true, trim: true },
  scheduledFor: { type: Date, default: null },
  sentAt: { type: Date, default: Date.now },
  read: { type: Boolean, default: false },
}, { timestamps: false });

notificationSchema.index({ userId: 1, sentAt: -1 });
notificationSchema.index({ userId: 1, read: 1 });
notificationSchema.index({ sourceId: 1, sourceType: 1 });
// Dedup index: fast lookup for "was this notification already sent today?"
notificationSchema.index({ userId: 1, sourceId: 1, type: 1, sentAt: -1 });
// TTL: auto-delete after 90 days
notificationSchema.index({ sentAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default mongoose.model<INotification>('Notification', notificationSchema);
