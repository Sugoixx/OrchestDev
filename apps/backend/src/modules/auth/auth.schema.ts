/**
 * Auth Zod Schemas — Notaly
 * Input validation for all auth endpoints.
 */

import { z } from 'zod';

/** POST /auth/check-email */
export const CheckEmailSchema = z.object({
  email: z.string().email('Email invalide').transform((v) => v.toLowerCase().trim()),
});

/** POST /auth/login */
export const LoginSchema = z.object({
  email: z.string().email('Email invalide').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1, 'Mot de passe requis'),
  device_fingerprint: z.string().max(128).optional(),
});

/** POST /auth/register */
export const RegisterSchema = z.object({
  name: z.string().min(1, 'Nom requis').max(100).trim(),
  email: z.string().email('Email invalide').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(8, 'Le mot de passe doit faire au moins 8 caractères').max(128),
});

/** POST /auth/register-passkey */
export const RegisterPasskeySchema = z.object({
  name: z.string().min(1, 'Nom requis').max(100).trim(),
  email: z.string().email('Email invalide').transform((v) => v.toLowerCase().trim()),
});

/** POST /auth/mfa/verify */
export const MFAVerifySchema = z.object({
  mfa_token: z.string().min(1, 'Token MFA requis'),
  method: z.enum(['totp', 'webauthn', 'passkey']),
  code: z.string().optional(), // TOTP code (6 digits or 8-char backup)
  response: z.any().optional(), // WebAuthn response object
  trust_device: z.boolean().optional(), // Trust this device for 30 days
  device_fingerprint: z.string().max(128).optional(),
  device_name: z.string().max(100).optional(),
});

/** POST /auth/mfa/totp/verify */
export const TOTPVerifySchema = z.object({
  code: z.string().min(6, 'Code requis').max(8),
});

/** POST /auth/mfa/webauthn/register */
export const WebAuthnRegisterSchema = z.object({
  response: z.any(), // WebAuthn registration response
  device_name: z.string().min(1).max(100).default('Mon appareil'),
});

/** POST /auth/mfa/webauthn/verify-options (userId optional for authenticated users) */
export const WebAuthnAuthOptionsSchema = z.object({
  user_id: z.string().optional(),
});

/** POST /auth/forgot-password */
export const ForgotPasswordSchema = z.object({
  email: z.string().email('Email invalide').transform((v) => v.toLowerCase().trim()),
});

/** POST /auth/reset-password */
export const ResetPasswordSchema = z.object({
  token: z.string().min(1, 'Token requis'),
  password: z.string().min(8, 'Le mot de passe doit faire au moins 8 caractères').max(128),
});

/** POST /auth/verify-reset-token */
export const VerifyResetTokenSchema = z.object({
  token: z.string().min(1, 'Token requis'),
});

// ─── Mobile Bridge Schemas ──────────────────────────────────

/** POST /auth/mobile-bridge/init */
export const MobileBridgeInitSchema = z.object({
  action: z.enum(['mfa-verify', 'webauthn-register', 'webauthn-login']),
  code_challenge: z.string().min(1, 'code_challenge requis'),
  code_challenge_method: z.literal('S256'),
  mfa_token: z.string().optional(),
  session_token: z.string().optional(),
  email: z.string().email().optional(),
});

/** POST /auth/mobile-bridge/complete */
export const MobileBridgeCompleteSchema = z.object({
  bridge_id: z.string().uuid('bridge_id invalide'),
  challenge_id: z.string().min(1, 'challenge_id requis'),
  webauthn_response: z.any(),
  device_name: z.string().max(100).optional(),
});

/** POST /auth/mobile-bridge/exchange */
export const MobileBridgeExchangeSchema = z.object({
  code: z.string().min(1, 'Code requis'),
  code_verifier: z.string().min(1, 'code_verifier requis'),
});

/** PUT /auth/password */
export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Mot de passe actuel requis'),
  newPassword: z.string().min(8, 'Le nouveau mot de passe doit faire au moins 8 caractères').max(128),
});
