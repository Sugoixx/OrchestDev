/**
 * Mobile Bridge Session Model — Notaly
 *
 * Temporary bridge sessions for WebAuthn ceremonies initiated from mobile.
 * Mobile opens system browser → browser handles WebAuthn → returns authorization code via deep link.
 * TTL: 5 minutes via expires_at index. Authorization codes expire in 60 seconds.
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IMobileBridgeSession extends Document {
  bridge_id: string;
  action: 'mfa-verify' | 'webauthn-register' | 'webauthn-login';
  user_id: string;
  mfa_token?: string;
  session_token?: string;
  code_challenge: string;
  code_challenge_method: 'S256';
  authorization_code?: string;
  status: 'pending' | 'completed' | 'exchanged';
  origin: string;
  created_at: Date;
  expires_at: Date;
  code_expires_at?: Date;
}

const mobileBridgeSessionSchema = new Schema<IMobileBridgeSession>({
  bridge_id: { type: String, required: true, unique: true },
  action: { type: String, enum: ['mfa-verify', 'webauthn-register', 'webauthn-login'], required: true },
  user_id: { type: String, required: true },
  mfa_token: { type: String, default: undefined },
  session_token: { type: String, default: undefined },
  code_challenge: { type: String, required: true },
  code_challenge_method: { type: String, enum: ['S256'], required: true, default: 'S256' },
  authorization_code: { type: String, default: undefined },
  status: { type: String, enum: ['pending', 'completed', 'exchanged'], required: true, default: 'pending' },
  origin: { type: String, required: true },
  created_at: { type: Date, default: Date.now },
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  code_expires_at: { type: Date, default: undefined },
});

export default mongoose.model<IMobileBridgeSession>('MobileBridgeSession', mobileBridgeSessionSchema, 'mobile_bridge_sessions');
