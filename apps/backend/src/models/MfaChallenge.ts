/**
 * MFA Challenge Model — Notaly
 *
 * Temporary WebAuthn challenges (registration + authentication + passwordless).
 * TTL: 5 minutes via expires_at index.
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IMfaChallenge extends Document {
  challenge_id: string;
  user_id: string | null; // null for passwordless
  challenge: string;
  type: 'registration' | 'authentication' | 'passwordless';
  expires_at: Date;
}

const mfaChallengeSchema = new Schema<IMfaChallenge>({
  challenge_id: { type: String, required: true, unique: true },
  user_id: { type: String, default: null },
  challenge: { type: String, required: true },
  type: { type: String, enum: ['registration', 'authentication', 'passwordless'], required: true },
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export default mongoose.model<IMfaChallenge>('MfaChallenge', mfaChallengeSchema, 'mfa_challenges');
