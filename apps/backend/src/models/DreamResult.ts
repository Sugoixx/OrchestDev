/**
 * DreamResult Model — Notaly
 *
 * Stores AI-generated suggestions produced overnight ("Dream Mode").
 * One dream per user per day max.
 */

import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IDreamSuggestion {
  type: 'habit' | 'insight' | 'challenge';
  title: string;
  description: string;
}

export interface IDreamResult extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  suggestions: IDreamSuggestion[];
  generatedAt: Date;
  seen: boolean;
  seenAt?: Date;
  createdAt: Date;
}

const dreamSuggestionSchema = new Schema<IDreamSuggestion>(
  {
    type: { type: String, enum: ['habit', 'insight', 'challenge'], required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
  },
  { _id: false },
);

const dreamResultSchema = new Schema<IDreamResult>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    suggestions: [dreamSuggestionSchema],
    generatedAt: { type: Date, default: Date.now },
    seen: { type: Boolean, default: false },
    seenAt: Date,
  },
  { timestamps: true },
);

dreamResultSchema.index({ userId: 1, generatedAt: -1 });

export default mongoose.model<IDreamResult>('DreamResult', dreamResultSchema);
