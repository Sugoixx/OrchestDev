/**
 * File Encryption Service (Shared)
 *
 * Centralizes AES-256-GCM file encryption/decryption for all modules.
 * Previously duplicated in staff-documents.service.ts and imported cross-module
 * by inscriptions.service.ts.
 *
 * Format: [16 bytes IV][16 bytes authTag][...ciphertext]
 * Key derivation: PBKDF2 (100K iterations, SHA-512, configurable salt)
 *
 * Usage:
 *   import { encryptFile, decryptFile } from '@/shared/services/file-encryption.service';
 *   encryptFile('/path/to/file');
 *   const buffer = decryptFile('/path/to/file');
 */

import crypto from 'crypto';
import fs from 'fs';

const DEFAULT_SALT = 'staff-doc-salt'; // Keep backward-compatible salt
const PBKDF2_ITERATIONS = 100_000;
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const MIN_ENCRYPTED_SIZE = IV_LENGTH + AUTH_TAG_LENGTH + 1; // 33 bytes minimum

/**
 * Derive encryption key from ENCRYPTION_KEY env var.
 * Returns null if ENCRYPTION_KEY is not set.
 */
function deriveKey(salt: string = DEFAULT_SALT): Buffer | null {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    console.warn('[file-encryption] ENCRYPTION_KEY not set, encryption disabled');
    return null;
  }
  return crypto.pbkdf2Sync(key, salt, PBKDF2_ITERATIONS, KEY_LENGTH, 'sha256');
}

/**
 * Encrypt a file in-place using AES-256-GCM.
 * The encrypted file format: [16 bytes IV][16 bytes authTag][...ciphertext]
 *
 * @param filePath - Absolute path to file to encrypt
 * @param salt - Optional salt for key derivation (default: 'staff-doc-salt')
 * @returns true if encrypted successfully, false on error or missing key
 */
export function encryptFile(filePath: string, salt?: string): boolean {
  try {
    const derivedKey = deriveKey(salt);
    if (!derivedKey) return false;

    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);

    const fileContent = fs.readFileSync(filePath);
    const encrypted = Buffer.concat([cipher.update(fileContent), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Write: [IV 16B][authTag 16B][ciphertext]
    const output = Buffer.concat([iv, authTag, encrypted]);
    fs.writeFileSync(filePath, output);

    return true;
  } catch (err) {
    console.error('[file-encryption] Encryption error:', err);
    return false;
  }
}

/**
 * Decrypt a file and return the plain Buffer.
 * Falls back to returning raw content if decryption fails or key is missing.
 *
 * @param filePath - Absolute path to encrypted file
 * @param salt - Optional salt for key derivation (default: 'staff-doc-salt')
 * @returns Decrypted buffer, or raw file content as fallback
 */
export function decryptFile(filePath: string, salt?: string): Buffer | null {
  try {
    const derivedKey = deriveKey(salt);
    if (!derivedKey) return fs.readFileSync(filePath); // No key = return raw

    const fileContent = fs.readFileSync(filePath);

    if (fileContent.length < MIN_ENCRYPTED_SIZE) {
      // Too small to be encrypted, return raw
      return fileContent;
    }

    const iv = fileContent.subarray(0, IV_LENGTH);
    const authTag = fileContent.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const ciphertext = fileContent.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

    const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch (err) {
    console.error('[file-encryption] Decryption error, returning raw:', err);
    return fs.readFileSync(filePath); // Fallback
  }
}

/**
 * Calculate SHA-256 checksum for a file (full file or first N bytes for speed).
 *
 * @param filePath - Absolute path to file
 * @param quickMode - If true, only hash first 4KB (default: false)
 * @returns Hex checksum string
 */
export function calculateFileChecksum(filePath: string, quickMode: boolean = false): string {
  try {
    if (!fs.existsSync(filePath)) return 'file-not-found';

    if (quickMode) {
      const buffer = Buffer.alloc(4096);
      const fd = fs.openSync(filePath, 'r');
      const bytesRead = fs.readSync(fd, buffer, 0, 4096, 0);
      fs.closeSync(fd);
      return crypto.createHash('sha256').update(buffer.subarray(0, bytesRead)).digest('hex');
    }

    const content = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(content).digest('hex');
  } catch {
    return 'checksum-error';
  }
}

/**
 * Get file info (size, MIME type, extension) from a path.
 * Centralizes MIME type detection used across modules.
 */
export function getFileInfo(filePath: string): {
  fileSize: number;
  mimeType: string;
  extension: string;
  filename: string;
} {
  const filename = require('path').basename(filePath);
  const extension = require('path').extname(filename).slice(1).toLowerCase();

  let fileSize = 0;
  try {
    if (fs.existsSync(filePath)) {
      fileSize = fs.statSync(filePath).size;
    }
  } catch { /* ignore */ }

  const MIME_MAP: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    txt: 'text/plain',
    csv: 'text/csv',
  };

  return {
    fileSize,
    mimeType: MIME_MAP[extension] || 'application/octet-stream',
    extension,
    filename,
  };
}
