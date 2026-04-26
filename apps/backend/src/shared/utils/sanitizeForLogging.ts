import { SENSITIVE_FIELDS } from './encryption';

function isPlainObject(v: any): v is Record<string, any> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function redactValue(value: any): any {
  if (typeof value === 'string') return '[REDACTED]';
  if (typeof value === 'number') return null;
  if (typeof value === 'boolean') return null;
  if (Array.isArray(value)) return value.map(() => '[REDACTED]');
  if (isPlainObject(value)) return '[REDACTED]';
  return '[REDACTED]';
}

export function sanitizeForLogging(obj: any, entityType?: keyof typeof SENSITIVE_FIELDS): any {
  if (!obj || typeof obj !== 'object') return obj;

  const sensitive = new Set<string>();

  // Add configured sensitive fields for the entity type
  if (entityType && SENSITIVE_FIELDS[entityType]) {
    for (const f of SENSITIVE_FIELDS[entityType]) sensitive.add(f);
  }

  // Common sensitive keys to always redact
  const common = [
    'password',
    'password_confirmation',
    'token',
    'access_token',
    'refresh_token',
    'iban',
    'bank_info',
    'credit_card',
    'cvv',
    'ssn',
    'social_security',
    'family_code',
  ];
  for (const k of common) sensitive.add(k);

  function recurse(value: any): any {
    if (Array.isArray(value)) {
      return value.map((v) => recurse(v));
    }
    if (isPlainObject(value)) {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(value)) {
        if (sensitive.has(k)) {
          out[k] = redactValue(v);
        } else {
          out[k] = recurse(v);
        }
      }
      return out;
    }
    return value;
  }

  return recurse(obj);
}

export default sanitizeForLogging;
