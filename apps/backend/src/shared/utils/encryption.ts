/**
 * ⚠️  CENTRALIZED FILE — Encryption (AES-256-GCM)
 * 
 * Source unique pour chiffrement données sensibles (email, phone) → RGPD obligatoire
 * Clé master depuis env variables (ENCRYPTION_KEY)
 * Utilisé dans : auth, families (email+phone), users (emailHash lookups)
 * Modification = sécurité critique RGPD
 */

import crypto from 'crypto';

// Encryption algorithm
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // 128 bits
const AUTH_TAG_LENGTH = 16; // 128 bits
const SALT_LENGTH = 32;

// Get encryption key from environment
function getEncryptionKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    throw new Error('ENCRYPTION_KEY not set in environment variables');
  }
  // Derive a 32-byte key using PBKDF2
  return crypto.pbkdf2Sync(key, 'rgpd-salt', 100000, 32, 'sha512');
}

/**
 * Encrypt a string value
 * Returns format: iv:authTag:encrypted (all base64)
 */
export function encrypt(plaintext: string): string {
  if (!plaintext) return plaintext;
  
  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    
    const authTag = cipher.getAuthTag();
    
    // Format: iv:authTag:encrypted
    return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted}`;
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error('Failed to encrypt data');
  }
}

/**
 * Decrypt a string value
 * Expects format: iv:authTag:encrypted (all base64)
 */
export function decrypt(ciphertext: string): string {
  if (!ciphertext || !ciphertext.includes(':')) return ciphertext;
  
  try {
    const key = getEncryptionKey();
    const parts = ciphertext.split(':');
    
    if (parts.length !== 3) {
      // Not encrypted data, return as-is
      return ciphertext;
    }
    
    const iv = Buffer.from(parts[0], 'base64');
    const authTag = Buffer.from(parts[1], 'base64');
    const encrypted = parts[2];
    
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    // Return masked value if decryption fails
    return '***ENCRYPTED***';
  }
}

/**
 * Check if a value is encrypted
 */
export function isEncrypted(value: unknown): boolean {
  if (!value || typeof value !== 'string') return false;
  const parts = value.split(':');
  return parts.length === 3 && parts[0].length > 10;
}

/**
 * Mask sensitive data for display (partial reveal)
 */
export function maskSensitiveData(value: string, type: 'email' | 'phone' | 'address' | 'revenue' | 'default' = 'default'): string {
  if (!value) return '';
  
  switch (type) {
    case 'email':
      // Show first 2 chars and domain: jo***@gmail.com
      const [local, domain] = value.split('@');
      if (!domain) return '***@***';
      return `${local.substring(0, 2)}***@${domain}`;
      
    case 'phone':
      // Show last 4 digits: *** ** ** 89
      return `*** *** ${value.slice(-4)}`;
      
    case 'address':
      // Show first word only
      const firstWord = value.split(' ')[0];
      return `${firstWord} ***`;
      
    case 'revenue':
      // Show range: 30 000 - 40 000 €
      const num = parseInt(value.replace(/\D/g, ''));
      const lower = Math.floor(num / 10000) * 10000;
      const upper = lower + 10000;
      return `${lower.toLocaleString('fr-FR')} - ${upper.toLocaleString('fr-FR')} €`;
      
    default:
      // Generic masking: show first and last char
      if (value.length <= 4) return '****';
      return `${value[0]}***${value[value.length - 1]}`;
  }
}

/**
 * Hash sensitive data for search (one-way)
 */
export function hashForSearch(value: string): string {
  if (!value) return '';
  const normalized = value.toLowerCase().trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Generate a secure random encryption key
 */
export function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString('base64');
}

/**
 * Sensitive fields configuration
 */
export const SENSITIVE_FIELDS = {
  user: ['email', 'phone', 'address', 'family_code'],
  child: ['medical_info', 'allergies', 'medications', 'emergency_contact_phone'],
  inscription: [
    // Common fields
    'address', 'emergency_contact',
    // Nested structure fields (representant format)
    'representant1.email', 'representant1.phone',
    'representant2.email', 'representant2.phone'
  ],
  // Representant object (when extracted from inscription.representant1/representant2)
  representant: ['email', 'phone'],
  financial: ['revenus', 'bank_info', 'iban'],
  recruitment_candidate: ['name', 'email', 'phone', 'address'],
  recruitment_contract: ['employee_name', 'salary_brut'],
  recruitment_payroll: ['employee_name', 'salary_brut']
};

/**
 * Traverse sensitive fields of an object and apply a transform.
 * Handles both flat ("email") and nested ("representant1.email") field paths.
 * @param obj The source object (shallow-cloned internally)
 * @param entityType Key into SENSITIVE_FIELDS
 * @param flatTransform Called for each flat field that is a non-empty string. Return new value or undefined to skip.
 * @param nestedTransform Called for each nested field that is a non-empty string. Return new value or undefined to skip.
 *   Both transforms receive (fieldName, currentValue, result) and should mutate result if they need side effects (e.g. adding _hash).
 */
function traverseSensitiveFields(
  obj: Record<string, any>,
  entityType: keyof typeof SENSITIVE_FIELDS,
  transform: (fieldName: string, value: string, result: Record<string, any>, parentKey?: string) => string | undefined,
): Record<string, any> {
  const fields = SENSITIVE_FIELDS[entityType] || [];
  const result = { ...obj };

  for (const field of fields) {
    if (field.includes('.')) {
      const [parentKey, childKey] = field.split('.');
      if (result[parentKey] && typeof result[parentKey] === 'object') {
        const nested = { ...result[parentKey] };
        if (nested[childKey] && typeof nested[childKey] === 'string') {
          const newVal = transform(childKey, nested[childKey], nested, parentKey);
          if (newVal !== undefined) {
            nested[childKey] = newVal;
            result[parentKey] = nested;
          }
        }
      }
    } else {
      if (result[field] && typeof result[field] === 'string') {
        const newVal = transform(field, result[field], result);
        if (newVal !== undefined) {
          result[field] = newVal;
        }
      }
    }
  }

  return result;
}

/**
 * Encrypt all sensitive fields in an object
 */
export function encryptSensitiveFields(obj: Record<string, any>, entityType: keyof typeof SENSITIVE_FIELDS): Record<string, any> {
  return traverseSensitiveFields(obj, entityType, (fieldName, value, container) => {
    if (isEncrypted(value)) return undefined; // skip already encrypted
    container[`${fieldName}_hash`] = hashForSearch(value);
    return encrypt(value);
  });
}

/**
 * Decrypt all sensitive fields in an object
 */
export function decryptSensitiveFields(obj: Record<string, any>, entityType: keyof typeof SENSITIVE_FIELDS): Record<string, any> {
  return traverseSensitiveFields(obj, entityType, (_fieldName, value) => {
    if (!isEncrypted(value)) return undefined; // skip non-encrypted
    return decrypt(value);
  });
}

/**
 * Determine mask type from field name
 */
function inferMaskType(fieldName: string): 'email' | 'phone' | 'address' | 'revenue' | 'default' {
  if (fieldName.includes('email')) return 'email';
  if (fieldName.includes('phone')) return 'phone';
  if (fieldName.includes('address')) return 'address';
  if (fieldName.includes('revenus') || fieldName.includes('revenue')) return 'revenue';
  return 'default';
}

/**
 * Mask all sensitive fields in an object for display
 */
export function maskSensitiveFields(obj: Record<string, any>, entityType: keyof typeof SENSITIVE_FIELDS): Record<string, any> {
  return traverseSensitiveFields(obj, entityType, (fieldName, value, container) => {
    let plaintext = value;
    if (isEncrypted(value)) {
      plaintext = decrypt(value);
    }
    container[`${fieldName}_masked`] = true;
    return maskSensitiveData(plaintext, inferMaskType(fieldName));
  });
}
