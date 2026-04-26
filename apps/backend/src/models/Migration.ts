/**
 * Migration Model — Notaly
 *
 * Tracks applied schema migrations to ensure each runs exactly once.
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IMigration extends Document {
  name: string;
  status: 'applied' | 'failed';
  appliedAt: Date;
  durationMs: number;
  error?: string;
}

const migrationSchema = new Schema<IMigration>({
  name: { type: String, required: true, unique: true },
  status: { type: String, enum: ['applied', 'failed'], required: true },
  appliedAt: { type: Date, default: Date.now },
  durationMs: { type: Number, default: 0 },
  error: { type: String },
});

export default mongoose.model<IMigration>('Migration', migrationSchema);
