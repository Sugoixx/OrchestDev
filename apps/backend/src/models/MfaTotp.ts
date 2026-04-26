/**
 * MFA TOTP Model — Notaly
 *
 * Stores TOTP secrets (encrypted) and hashed backup codes.
 * One TOTP config per user.
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IMfaTotp extends Document {
  user_id: string;
  secret: string; // encrypted via AES-256-GCM
  verified: boolean; // false = pending setup, true = active
  backup_codes: string[]; // SHA-256 hashed
  created_at: Date;
}

const mfaTotpSchema = new Schema<IMfaTotp>({
  user_id: { type: String, required: true, unique: true },
  secret: { type: String, required: true },
  verified: { type: Boolean, default: false },
  backup_codes: { type: [String], default: [] },
  created_at: { type: Date, default: Date.now },
});

export default mongoose.model<IMfaTotp>('MfaTotp', mfaTotpSchema, 'mfa_totp');
