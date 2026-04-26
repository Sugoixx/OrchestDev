/**
 * PublishChecklist Model — Notaly
 *
 * Interactive checklist for store publishing, per platform.
 * Items are seeded with default steps and can be auto-checked.
 */
import mongoose, { Schema, Document } from 'mongoose';

export interface IChecklistItem {
  key: string;
  label: string;
  category: 'account' | 'assets' | 'listing' | 'technical' | 'compliance' | 'build' | 'submit';
  completed: boolean;
  completedAt: Date | null;
  autoCheck: boolean;
  notes: string;
}

export interface IPublishChecklist extends Document {
  platform: 'android' | 'ios';
  items: IChecklistItem[];
  createdAt: Date;
  updatedAt: Date;
}

const checklistItemSchema = new Schema<IChecklistItem>({
  key: { type: String, required: true },
  label: { type: String, required: true },
  category: {
    type: String,
    enum: ['account', 'assets', 'listing', 'technical', 'compliance', 'build', 'submit'],
    required: true,
  },
  completed: { type: Boolean, default: false },
  completedAt: { type: Date, default: null },
  autoCheck: { type: Boolean, default: false },
  notes: { type: String, default: '' },
}, { _id: false });

const publishChecklistSchema = new Schema<IPublishChecklist>({
  platform: { type: String, enum: ['android', 'ios'], required: true, unique: true },
  items: [checklistItemSchema],
}, { timestamps: true });

export default mongoose.model<IPublishChecklist>('PublishChecklist', publishChecklistSchema);
