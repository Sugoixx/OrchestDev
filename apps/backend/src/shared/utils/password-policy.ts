import crypto from 'crypto';

/**
 * ═══════════════════════════════════════════════════════════════
 * PASSWORD POLICY — Shared utility
 * ═══════════════════════════════════════════════════════════════
 * 
 * Centralized password policy for the entire application.
 * Import this in any module that needs to:
 *   - Validate a password against the policy
 *   - Generate a compliant password (for auto-created accounts)
 * 
 * Policy:
 *   - Minimum 12 characters
 *   - At least 1 uppercase letter (A-Z)
 *   - At least 1 lowercase letter (a-z)
 *   - At least 1 digit (0-9)
 *   - At least 1 special character (!@#$%^&*)
 */

export const PASSWORD_POLICY = {
  MIN_LENGTH: 12,
  PATTERNS: {
    uppercase: /[A-Z]/,
    lowercase: /[a-z]/,
    digit: /\d/,
    special: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/,
  },
  REQUIREMENTS_FR: [
    '✓ Au minimum 12 caractères',
    '✓ Au moins 1 lettre majuscule (A-Z)',
    '✓ Au moins 1 lettre minuscule (a-z)',
    '✓ Au moins 1 chiffre (0-9)',
    '✓ Au moins 1 caractère spécial (!@#$%^&*)',
  ],
} as const;

/**
 * Validate a password against the policy.
 * Returns { valid, errors } — errors is an array of French messages.
 */
export function validatePasswordStrength(password: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (password.length < PASSWORD_POLICY.MIN_LENGTH) {
    errors.push(
      `Le mot de passe doit contenir au minimum ${PASSWORD_POLICY.MIN_LENGTH} caractères (actuellement ${password.length})`
    );
  }

  if (!PASSWORD_POLICY.PATTERNS.uppercase.test(password)) {
    errors.push('Le mot de passe doit contenir au moins une lettre majuscule (A-Z)');
  }

  if (!PASSWORD_POLICY.PATTERNS.lowercase.test(password)) {
    errors.push('Le mot de passe doit contenir au moins une lettre minuscule (a-z)');
  }

  if (!PASSWORD_POLICY.PATTERNS.digit.test(password)) {
    errors.push('Le mot de passe doit contenir au moins un chiffre (0-9)');
  }

  if (!PASSWORD_POLICY.PATTERNS.special.test(password)) {
    errors.push('Le mot de passe doit contenir au moins un caractère spécial (!@#$%^&*)');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Generate a cryptographically secure random password that
 * is guaranteed to comply with the password policy.
 * 
 * @param length - Target length (minimum 12, default 14)
 * @returns A policy-compliant random password
 */
export function generateCompliantPassword(length: number = 14): string {
  const effectiveLength = Math.max(length, PASSWORD_POLICY.MIN_LENGTH);

  const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const LOWER = 'abcdefghijklmnopqrstuvwxyz';
  const DIGITS = '0123456789';
  const SPECIAL = '!@#$%^&*()_+-=';
  const ALL = UPPER + LOWER + DIGITS + SPECIAL;

  // Guarantee at least one of each required category
  const mandatory = [
    UPPER[crypto.randomInt(UPPER.length)],
    LOWER[crypto.randomInt(LOWER.length)],
    DIGITS[crypto.randomInt(DIGITS.length)],
    SPECIAL[crypto.randomInt(SPECIAL.length)],
  ];

  // Fill the rest with random chars from the full set
  const rest: string[] = [];
  for (let i = mandatory.length; i < effectiveLength; i++) {
    rest.push(ALL[crypto.randomInt(ALL.length)]);
  }

  // Combine and shuffle using Fisher-Yates with crypto randomness
  const chars = [...mandatory, ...rest];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}
