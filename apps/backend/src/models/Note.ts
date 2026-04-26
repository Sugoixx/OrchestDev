import mongoose, { Schema, Document } from 'mongoose';

export interface INote extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  content: string;
  tags: string[];
  backgroundColor: string | null;
  isPinned: boolean;
  isLocked: boolean;
  lockPasswordHash: string | null;
  archivedAt: Date | null;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const noteSchema = new Schema<INote>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, default: '', trim: true },
  content: { type: String, default: '', trim: true },
  tags: { type: [String], default: [] },
  backgroundColor: { type: String, default: null },
  isPinned: { type: Boolean, default: false },
  isLocked: { type: Boolean, default: false },
  lockPasswordHash: { type: String, default: null },
  archivedAt: { type: Date, default: null },
  order: { type: Number, default: 0 },
}, { timestamps: true });

noteSchema.index({ userId: 1, archivedAt: 1 });
noteSchema.index({ userId: 1, tags: 1 });

export default mongoose.model<INote>('Note', noteSchema);
