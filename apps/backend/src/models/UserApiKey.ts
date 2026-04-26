/**
 * UserApiKey Model — Notaly
 *
 * Stores user-provided API keys (BYOK — Bring Your Own Key)
 * encrypted at rest with AES-256-GCM using API_KEY_ENCRYPTION_SECRET.
 */
import mongoose, { Schema, Document } from 'mongoose';
import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

export interface IUserApiKey extends Document {
  userId: mongoose.Types.ObjectId;
  provider: 'openai' | 'anthropic' | 'openrouter' | 'ollama';
  aiModel: string;
  encryptedKey: string;
  iv: string;
  tag: string;
  createdAt: Date;
  updatedAt: Date;
}

const userApiKeySchema = new Schema<IUserApiKey>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  provider: { type: String, enum: ['openai', 'anthropic', 'openrouter', 'ollama', 'gemini', 'mistral'], required: true },
  aiModel: { type: String, required: true, default: 'gpt-5.4-nano' },
  encryptedKey: { type: String, required: true },
  iv: { type: String, required: true },
  tag: { type: String, required: true },
}, { timestamps: true });

userApiKeySchema.index({ userId: 1, provider: 1 }, { unique: true });

/**
 * Derive a 32-byte key from the env secret using SHA-256.
 */
function deriveKey(): Buffer {
  const secret = process.env.API_KEY_ENCRYPTION_SECRET;
  if (!secret) throw new Error('API_KEY_ENCRYPTION_SECRET is not set');
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypt an API key before storage.
 */
export function encryptApiKey(plainKey: string): { encryptedKey: string; iv: string; tag: string } {
  const key = deriveKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plainKey, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag();
  return {
    encryptedKey: encrypted,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
  };
}

/**
 * Decrypt a stored API key.
 */
export function decryptApiKey(encryptedKey: string, iv: string, tag: string): string {
  const key = deriveKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(tag, 'hex'));
  let decrypted = decipher.update(encryptedKey, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export default mongoose.model<IUserApiKey>('UserApiKey', userApiKeySchema);
