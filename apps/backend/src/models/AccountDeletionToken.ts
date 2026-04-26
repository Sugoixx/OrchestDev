/**
 * Account Deletion Token Model — Notaly
 *
 * Secure account deletion confirmation tokens with 24-hour TTL.
 * Token is stored hashed (SHA-256) — never plaintext.
 */

import mongoose, { Schema, Document } from 'mongoose';

export interface IAccountDeletionToken extends Document {
  token_hash: string; // SHA-256 hash of actual token
  user_id: string;
  rgpd_request_id: string; // linked RGPD request
  expires_at: Date;
}

const accountDeletionTokenSchema = new Schema<IAccountDeletionToken>({
  token_hash: { type: String, required: true, unique: true },
  user_id: { type: String, required: true, index: true },
  rgpd_request_id: { type: String, required: true },
  expires_at: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export default mongoose.model<IAccountDeletionToken>('AccountDeletionToken', accountDeletionTokenSchema, 'account_deletion_tokens');
