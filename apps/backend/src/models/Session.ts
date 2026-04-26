/**
 * Session Model — Notaly
 *
 * DB-backed sessions for revocable JWT tokens.
 * TTL index on expires_at ensures automatic cleanup.
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface ISession extends Document {
  session_id: string;
  user_id: string;
  email: string;
  role: string;
  mfa_setup_required: boolean;
  ip: string;
  user_agent: string;
  expires_at: Date;
  revoked: boolean;
  created_at: Date;
}

const sessionSchema = new Schema<ISession>({
  session_id: { type: String, required: true, unique: true },
  user_id: { type: String, required: true, index: true },
  email: { type: String, required: true },          // stored encrypted
  role: { type: String, required: true },
  mfa_setup_required: { type: Boolean, default: false },
  ip: { type: String, default: '' },
  user_agent: { type: String, default: '' },
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  revoked: { type: Boolean, default: false },
  created_at: { type: Date, default: Date.now },
});

export default mongoose.model<ISession>('Session', sessionSchema, 'user_sessions');
