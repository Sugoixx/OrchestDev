/**
 * CoachApplication Model — Notaly
 *
 * Users can apply to become a human coach.
 * Admin reviews and approves/rejects.
 */

import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ICoachApplication extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  bio: string;
  specialties: string[];
  motivation: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const coachApplicationSchema = new Schema<ICoachApplication>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    bio: { type: String, required: true, maxlength: 2000 },
    specialties: { type: [String], default: [] },
    motivation: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: null, maxlength: 1000 },
  },
  { timestamps: true },
);

coachApplicationSchema.index({ status: 1 });

export default mongoose.model<ICoachApplication>('CoachApplication', coachApplicationSchema);
