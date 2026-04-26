/**
 * Password Reset Token Model — Notaly
 *
 * Secure password reset tokens with 1-hour TTL.
 * Token is stored hashed (SHA-256) — never plaintext.
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IPasswordResetToken extends Document {
  token_hash: string; // SHA-256 hash of actual token
  user_id: string;
  expires_at: Date;
}

const passwordResetTokenSchema = new Schema<IPasswordResetToken>({
  token_hash: { type: String, required: true, unique: true },
  user_id: { type: String, required: true },
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export default mongoose.model<IPasswordResetToken>('PasswordResetToken', passwordResetTokenSchema, 'password_reset_tokens');
