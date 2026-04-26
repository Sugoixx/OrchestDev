/**
 * Companion Model — Notaly
 *
 * Gamification: virtual companion that grows with user's habit streaks.
 * Deterministic generation (seeded from userId) for consistency.
 */

import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type CompanionSpecies = 'fox' | 'owl' | 'cat' | 'bear' | 'rabbit' | 'wolf' | 'phoenix';
export type CompanionRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type CompanionPersonality = 'encourager' | 'tough_coach' | 'friend' | 'sage';

export interface ICompanion extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  species: CompanionSpecies;
  rarity: CompanionRarity;
  personality: CompanionPersonality;
  level: number;
  xp: number;
  unlockedTraits: string[];
  createdAt: Date;
  updatedAt: Date;
}

const companionSchema = new Schema<ICompanion>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true },
    species: {
      type: String,
      enum: ['fox', 'owl', 'cat', 'bear', 'rabbit', 'wolf', 'phoenix'],
      required: true,
    },
    rarity: {
      type: String,
      enum: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
      default: 'common',
    },
    personality: {
      type: String,
      enum: ['encourager', 'tough_coach', 'friend', 'sage'],
      default: 'encourager',
    },
    level: { type: Number, default: 1 },
    xp: { type: Number, default: 0 },
    unlockedTraits: [String],
  },
  { timestamps: true },
);

export default mongoose.model<ICompanion>('Companion', companionSchema);
