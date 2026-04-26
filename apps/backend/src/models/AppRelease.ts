/**
 * AppRelease Model — Notaly
 *
 * Tracks app versions, builds, and store submissions.
 * Status workflow: draft → building → built → submitted → in_review → approved → rejected → published
 */
import mongoose, { Schema, Document, Types } from 'mongoose';

export type ReleaseStatus = 'draft' | 'building' | 'built' | 'submitted' | 'in_review' | 'approved' | 'rejected' | 'published';
export type ReleasePlatform = 'android' | 'ios' | 'both';
export type ReleaseTrack = 'internal' | 'closed' | 'open' | 'production';
export type ReleaseChannel = 'stable' | 'beta';

export interface IAppRelease extends Document {
  version: string;
  versionCode: number;
  platform: ReleasePlatform;
  status: ReleaseStatus;
  channel: ReleaseChannel;
  changelog: string;
  changelogPublic: string;
  buildId: string;
  buildUrl: string;
  track: ReleaseTrack;
  submittedAt: Date | null;
  publishedAt: Date | null;
  reviewNotes: string;
  notifiedAt: Date | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const appReleaseSchema = new Schema<IAppRelease>({
  version: { type: String, required: true },
  versionCode: { type: Number, required: true },
  platform: { type: String, enum: ['android', 'ios', 'both'], required: true },
  status: {
    type: String,
    enum: ['draft', 'building', 'built', 'submitted', 'in_review', 'approved', 'rejected', 'published'],
    default: 'draft',
  },
  channel: { type: String, enum: ['stable', 'beta'], default: 'stable' },
  changelog: { type: String, default: '' },
  changelogPublic: { type: String, default: '' },
  buildId: { type: String, default: '' },
  buildUrl: { type: String, default: '' },
  track: { type: String, enum: ['internal', 'closed', 'open', 'production'], default: 'internal' },
  submittedAt: { type: Date, default: null },
  publishedAt: { type: Date, default: null },
  reviewNotes: { type: String, default: '' },
  notifiedAt: { type: Date, default: null },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

appReleaseSchema.index({ version: 1, platform: 1 });
appReleaseSchema.index({ status: 1 });
appReleaseSchema.index({ channel: 1, status: 1, platform: 1 });

export default mongoose.model<IAppRelease>('AppRelease', appReleaseSchema);
