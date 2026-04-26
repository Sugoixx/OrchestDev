import mongoose, { Schema, Document } from 'mongoose';
import type { IDeployResult } from './AIJob.js';

export type DeployStatus = 'queued' | 'in_progress' | 'success' | 'failure' | 'cancelled';
export type IdeaType = 'note' | 'deploy';

export interface IDeployHistoryEntry {
  status: DeployStatus;
  timestamp: Date;
  message?: string;
}

export interface IIdeaVersion {
  /** Full content (legacy) or null when using diff storage */
  content: string | null;
  /** Line diff from this version to the next (compact storage) */
  diff: Record<string, unknown> | null;
  deployResult: IDeployResult | null;
  deployStatus: string | null;
  versionNumber: number;
  savedAt: Date;
}

export interface IIdea extends Document {
  userId: mongoose.Types.ObjectId;
  content: string;
  type: IdeaType;
  deployStatus: DeployStatus | null;
  deployHistory: IDeployHistoryEntry[];
  deployedAt: Date | null;
  aiJobId: mongoose.Types.ObjectId | null;
  deployResult: IDeployResult | null;
  versions: IIdeaVersion[];
  order: number;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
  backgroundColor: string | null;
  reminderTime: string | null;
  isLocked: boolean;
  lockPasswordHash: string | null;
  projectId: mongoose.Types.ObjectId | null;
}

const deployHistorySchema = new Schema<IDeployHistoryEntry>({
  status: { type: String, enum: ['queued', 'in_progress', 'success', 'failure', 'cancelled'], required: true },
  timestamp: { type: Date, default: Date.now },
  message: { type: String, trim: true },
}, { _id: false });

const ideaVersionSchema = new Schema<IIdeaVersion>({
  content: { type: String, default: null },
  diff: { type: Schema.Types.Mixed, default: null },
  deployResult: { type: Schema.Types.Mixed, default: null },
  deployStatus: { type: String, default: null },
  versionNumber: { type: Number, required: true },
  savedAt: { type: Date, default: Date.now },
}, { _id: false });

const ideaSchema = new Schema<IIdea>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  content: { type: String, required: true, trim: true },
  type: { type: String, enum: ['note', 'deploy'], default: 'note' },
  // No enum constraint here — null is the default, validation is done in route handlers
  deployStatus: { type: String, default: null },
  deployHistory: { type: [deployHistorySchema], default: [] },
  deployedAt: { type: Date, default: null },
  aiJobId: { type: Schema.Types.ObjectId, ref: 'AIJob', default: null },
  deployResult: { type: Schema.Types.Mixed, default: null },
  versions: { type: [ideaVersionSchema], default: [] },
  order: { type: Number, default: 0 },
  archivedAt: { type: Date, default: null },
  backgroundColor: { type: String, default: null },
  reminderTime: { type: String, default: null, validate: { validator: (v: string | null) => v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), message: 'Format HH:mm requis' } },
  isLocked: { type: Boolean, default: false },
  lockPasswordHash: { type: String, default: null },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
}, { timestamps: true });

ideaSchema.index({ userId: 1, type: 1 });

export default mongoose.model<IIdea>('Idea', ideaSchema);
