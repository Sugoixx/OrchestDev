/**
 * MFA WebAuthn Model — Notaly
 *
 * Stores WebAuthn/FIDO2 credentials (public keys, counters).
 * Multiple credentials per user (e.g. YubiKey + laptop + phone passkey).
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IMfaWebauthn extends Document {
  user_id: string;
  credential_id: string; // base64url
  public_key: string; // base64url
  counter: number;
  device_name: string;
  transports: string[];
  created_at: Date;
}

const mfaWebauthnSchema = new Schema<IMfaWebauthn>({
  user_id: { type: String, required: true, index: true },
  credential_id: { type: String, required: true, unique: true },
  public_key: { type: String, required: true },
  counter: { type: Number, default: 0 },
  device_name: { type: String, default: 'Unknown device' },
  transports: { type: [String], default: [] },
  created_at: { type: Date, default: Date.now },
});

export default mongoose.model<IMfaWebauthn>('MfaWebauthn', mfaWebauthnSchema, 'mfa_webauthn');
