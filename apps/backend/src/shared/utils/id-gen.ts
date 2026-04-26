import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

export function generateId(prefix: string): string {
  return `${prefix}_${uuidv4().replace(/-/g, '').slice(0, 12)}`;
}

/**
 * Generate a 4-digit family code
 * Used for family identification and parent login challenge
 */
export function generateFamilyCode(): string {
  return Math.floor(Math.random() * 10000).toString().padStart(4, '0');
}

/**
 * Generate a secure random password — DEPRECATED
 * Use generateCompliantPassword() from '../../shared/utils/password-policy' instead.
 * Kept for backward compatibility, now delegates to the shared utility.
 */
export { generateCompliantPassword as generateSecurePassword } from './password-policy';
