import mongoose, { Schema, Document } from 'mongoose';

export interface IProject extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  color: string;
  icon: string;
  order: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const projectSchema = new Schema<IProject>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  color: { type: String, default: '#7c5cfc' },
  icon: { type: String, default: 'folder' },
  order: { type: Number, default: 0 },
  archivedAt: { type: Date, default: null },
}, { timestamps: true });

projectSchema.index({ userId: 1, archivedAt: 1 });

export default mongoose.model<IProject>('Project', projectSchema);
