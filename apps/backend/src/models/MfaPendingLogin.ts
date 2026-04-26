/**
 * MFA Pending Login Model — Notaly
 *
 * Temporary tokens for multi-step MFA login.
 * After password verification, a pending login is created.
 * User must complete MFA within 5 minutes (TTL).
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IMfaPendingLogin extends Document {
  token: string; // 32 bytes hex, unique
  user_id: string;
  methods: string[]; // available MFA methods: ['totp', 'webauthn']
  attempts: number; // failed MFA verification attempts
  max_attempts: number; // max allowed (default 5)
  expires_at: Date;
}

const mfaPendingLoginSchema = new Schema<IMfaPendingLogin>({
  token: { type: String, required: true, unique: true },
  user_id: { type: String, required: true },
  methods: { type: [String], default: [] },
  attempts: { type: Number, default: 0 },
  max_attempts: { type: Number, default: 5 },
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export default mongoose.model<IMfaPendingLogin>('MfaPendingLogin', mfaPendingLoginSchema, 'mfa_pending_logins');
