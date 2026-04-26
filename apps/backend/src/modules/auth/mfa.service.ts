/**
 * MFA Service — Notaly
 *
 * TOTP (Google Authenticator) + WebAuthn/FIDO2 (YubiKey, passkeys) + Passwordless.
 * Uses otpauth for TOTP, @simplewebauthn/server v10+ for WebAuthn.
 * TOTP secrets are encrypted via AES-256-GCM (shared/utils/encryption.ts).
 */

import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import * as OTPAuth from 'otpauth';
import * as QRCode from 'qrcode';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
  AuthenticatorTransportFuture,
} from '@simplewebauthn/server';

import User from '../../models/User.js';
import MfaTotp from '../../models/MfaTotp.js';
import MfaWebauthn from '../../models/MfaWebauthn.js';
import MfaChallenge from '../../models/MfaChallenge.js';
import MfaPendingLogin from '../../models/MfaPendingLogin.js';
import { encrypt, decrypt } from '../../shared/utils/encryption.js';
import { logActivity } from '../activity-logs/activity-log.service.js';

// ─── WebAuthn Config ────────────────────────────────────────

const RP_ID = process.env.WEBAUTHN_RP_ID || 'localhost';
const RP_NAME = process.env.WEBAUTHN_RP_NAME || 'Notaly';
const DEFAULT_ORIGIN = process.env.WEBAUTHN_ORIGIN || 'http://localhost:5173';

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Extract origin from Request headers (req.origin or constructed from protocol/host).
 * Falls back to DEFAULT_ORIGIN env var if not found.
 */
export function getClientOrigin(req: any): string {
  // Try Origin header (sent by browsers in CORS requests)
  if (req.headers.origin) {
    return req.headers.origin;
  }

  // Construct from protocol + hostname
  if (req.protocol && req.hostname) {
    const protocol = req.protocol || 'http';
    const port = req.socket?.remotePort || '';
    const host = req.hostname;
    // Only add port if it's non-standard
    if ((protocol === 'https' && port === '443') || (protocol === 'http' && port === '80')) {
      return `${protocol}://${host}`;
    }
    return port ? `${protocol}://${host}:${port}` : `${protocol}://${host}`;
  }

  // Fall back to default
  return DEFAULT_ORIGIN;
}
const BACKUP_CODE_LENGTH = 8;
const BACKUP_CODE_COUNT = 10;

// ═══════════════════════════════════════════════════════════════
// TOTP
// ═══════════════════════════════════════════════════════════════

/**
 * Generate TOTP secret + QR code + backup codes.
 * Stores as pending (verified: false) until user confirms with a code.
 */
export async function setupTOTP(userId: string) {
  // Remove any existing pending (unverified) TOTP
  await MfaTotp.deleteOne({ user_id: userId, verified: false });

  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: RP_NAME,
    label: (await User.findById(userId).select('email').lean())?.email || 'user',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  const uri = totp.toString();
  const qrCode = await QRCode.toDataURL(uri);

  // Generate backup codes
  const { plainCodes, hashedCodes } = generateBackupCodes();

  // Store pending TOTP (encrypted secret)
  await MfaTotp.create({
    user_id: userId,
    secret: encrypt(secret.base32),
    verified: false,
    backup_codes: hashedCodes,
  });

  return { qr_code: qrCode, secret: secret.base32, backup_codes: plainCodes };
}

/**
 * Verify TOTP code during initial setup and activate MFA.
 */
export async function verifyAndEnableTOTP(userId: string, code: string) {
  const pending = await MfaTotp.findOne({ user_id: userId, verified: false });
  if (!pending) throw new Error('Aucune configuration TOTP en attente');

  const secret = decrypt(pending.secret);
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });

  const delta = totp.validate({ token: code, window: 1 });
  if (delta === null) throw new Error('Code TOTP invalide');

  // Activate
  await MfaTotp.updateOne({ _id: pending._id }, { verified: true });
  await User.updateOne(
    { _id: userId },
    { mfa_enabled: true, mfa_setup_required: false },
  );

  // Clear the mfa_setup_required flag on active sessions
  const Session = (await import('../../models/Session.js')).default;
  await Session.updateMany(
    { user_id: userId, mfa_setup_required: true, revoked: false },
    { mfa_setup_required: false },
  );

  await logActivity({
    action: 'auth.mfa_totp_enabled',
    actorId: userId,
    actorType: 'user',
    severity: 'high',
  });
}

/**
 * Validate a TOTP code (login flow). Falls back to backup codes.
 */
export async function validateTOTP(userId: string, code: string): Promise<boolean> {
  const totpDoc = await MfaTotp.findOne({ user_id: userId, verified: true });
  if (!totpDoc) return false;

  const secret = decrypt(totpDoc.secret);
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });

  // Try TOTP code first
  const delta = totp.validate({ token: code, window: 1 });
  if (delta !== null) return true;

  // Try backup codes (one-time use)
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');
  const idx = totpDoc.backup_codes.indexOf(codeHash);
  if (idx !== -1) {
    // Consume the backup code
    totpDoc.backup_codes.splice(idx, 1);
    await MfaTotp.updateOne({ _id: totpDoc._id }, { backup_codes: totpDoc.backup_codes });

    await logActivity({
      action: 'auth.mfa_backup_code_used',
      actorId: userId,
      actorType: 'user',
      severity: 'high',
      details: { remaining: totpDoc.backup_codes.length },
    });

    return true;
  }

  return false;
}

/**
 * Disable TOTP for a user.
 */
export async function disableTOTP(userId: string) {
  await MfaTotp.deleteMany({ user_id: userId });
  await updateMfaEnabledStatus(userId);

  await logActivity({
    action: 'auth.mfa_totp_disabled',
    actorId: userId,
    actorType: 'user',
    severity: 'high',
  });
}

/**
 * Regenerate 10 new backup codes.
 */
export async function regenerateBackupCodes(userId: string) {
  const totpDoc = await MfaTotp.findOne({ user_id: userId, verified: true });
  if (!totpDoc) throw new Error('TOTP non activé');

  const { plainCodes, hashedCodes } = generateBackupCodes();
  await MfaTotp.updateOne({ _id: totpDoc._id }, { backup_codes: hashedCodes });

  await logActivity({
    action: 'auth.mfa_backup_codes_regenerated',
    actorId: userId,
    actorType: 'user',
    severity: 'high',
  });

  return plainCodes;
}

// ═══════════════════════════════════════════════════════════════
// WebAuthn — Registration
// ═══════════════════════════════════════════════════════════════

export async function generateWebAuthnRegistrationOpts(userId: string, origin: string = DEFAULT_ORIGIN) {
  const user = await User.findById(userId).select('email name').lean();
  if (!user) throw new Error('Utilisateur non trouvé');

  // Exclude already registered credentials
  const existingCreds = await MfaWebauthn.find({ user_id: userId }).select('credential_id transports').lean();

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userName: user.email,
    userDisplayName: user.name,
    attestationType: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
    excludeCredentials: existingCreds.map((c) => ({
      id: c.credential_id,
      transports: c.transports as AuthenticatorTransportFuture[],
    })),
  });

  // Store challenge
  const challenge_id = uuidv4();
  await MfaChallenge.create({
    challenge_id,
    user_id: userId,
    challenge: options.challenge,
    type: 'registration',
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS),
  });

  return { options, challenge_id };
}

export async function verifyWebAuthnRegistration(
  userId: string,
  challengeId: string,
  response: RegistrationResponseJSON,
  deviceName: string,
  origin: string = DEFAULT_ORIGIN,
) {
  const challengeDoc = await MfaChallenge.findOneAndDelete({
    challenge_id: challengeId,
    user_id: userId,
    type: 'registration',
    expires_at: { $gt: new Date() },
  });
  if (!challengeDoc) throw new Error('Challenge expiré ou invalide');

  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: challengeDoc.challenge,
    expectedOrigin: origin,
    expectedRPID: RP_ID,
    requireUserVerification: false, // matches 'preferred'
  });

  if (!verification.verified || !verification.registrationInfo) {
    throw new Error('Vérification WebAuthn échouée');
  }

  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;

  await MfaWebauthn.create({
    user_id: userId,
    credential_id: credential.id,
    public_key: Buffer.from(credential.publicKey).toString('base64url'),
    counter: credential.counter,
    device_name: deviceName,
    transports: response.response.transports || [],
  });

  // Enable MFA on user and clear setup flag
  await User.updateOne(
    { _id: userId },
    { mfa_enabled: true, mfa_setup_required: false },
  );

  const Session = (await import('../../models/Session.js')).default;
  await Session.updateMany(
    { user_id: userId, mfa_setup_required: true, revoked: false },
    { mfa_setup_required: false },
  );

  await logActivity({
    action: 'auth.mfa_webauthn_registered',
    actorId: userId,
    actorType: 'user',
    severity: 'high',
    details: { deviceName, credentialDeviceType, credentialBackedUp },
  });

  return { verified: true };
}

// ═══════════════════════════════════════════════════════════════
// WebAuthn — Authentication
// ═══════════════════════════════════════════════════════════════

export async function generateWebAuthnAuthOpts(userId: string, origin: string = DEFAULT_ORIGIN) {
  const credentials = await MfaWebauthn.find({ user_id: userId }).select('credential_id transports').lean();
  if (credentials.length === 0) throw new Error('Aucune clé WebAuthn enregistrée');

  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    userVerification: 'preferred',
    allowCredentials: credentials.map((c) => ({
      id: c.credential_id,
      transports: c.transports as AuthenticatorTransportFuture[],
    })),
  });

  const challenge_id = uuidv4();
  await MfaChallenge.create({
    challenge_id,
    user_id: userId,
    challenge: options.challenge,
    type: 'authentication',
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS),
  });

  return { options, challenge_id };
}

export async function verifyWebAuthnAuth(
  userId: string,
  challengeId: string,
  response: AuthenticationResponseJSON,
  origin: string = DEFAULT_ORIGIN,
): Promise<boolean> {
  const challengeDoc = await MfaChallenge.findOneAndDelete({
    challenge_id: challengeId,
    user_id: userId,
    type: 'authentication',
    expires_at: { $gt: new Date() },
  });
  if (!challengeDoc) throw new Error('Challenge expiré ou invalide');

  const credentialDoc = await MfaWebauthn.findOne({
    user_id: userId,
    credential_id: response.id,
  });
  if (!credentialDoc) throw new Error('Clé WebAuthn non trouvée');

  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challengeDoc.challenge,
    expectedOrigin: origin,
    expectedRPID: RP_ID,
    requireUserVerification: false,
    credential: {
      id: credentialDoc.credential_id,
      publicKey: Buffer.from(credentialDoc.public_key, 'base64url'),
      counter: credentialDoc.counter,
      transports: credentialDoc.transports as AuthenticatorTransportFuture[],
    },
  });

  if (!verification.verified) return false;

  // Update counter
  await MfaWebauthn.updateOne(
    { _id: credentialDoc._id },
    { counter: verification.authenticationInfo.newCounter },
  );

  return true;
}

// ═══════════════════════════════════════════════════════════════
// WebAuthn — Credential Management
// ═══════════════════════════════════════════════════════════════

export async function listWebAuthnCredentials(userId: string) {
  return MfaWebauthn.find({ user_id: userId })
    .select('credential_id device_name transports created_at')
    .lean();
}

export async function removeWebAuthnCredential(userId: string, credentialId: string) {
  const result = await MfaWebauthn.deleteOne({ user_id: userId, credential_id: credentialId });
  if (result.deletedCount === 0) throw new Error('Clé non trouvée');

  await updateMfaEnabledStatus(userId);

  await logActivity({
    action: 'auth.mfa_webauthn_removed',
    actorId: userId,
    actorType: 'user',
    severity: 'high',
    details: { credentialId },
  });
}

// ═══════════════════════════════════════════════════════════════
// Passwordless Login (Discoverable Credentials / Passkeys)
// ═══════════════════════════════════════════════════════════════

export async function generatePasswordlessOptions(origin: string = DEFAULT_ORIGIN) {
  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    userVerification: 'preferred',
    allowCredentials: [], // Empty → browser shows all passkeys for this RP
  });

  const challenge_id = uuidv4();
  await MfaChallenge.create({
    challenge_id,
    user_id: null, // Not tied to a specific user
    challenge: options.challenge,
    type: 'passwordless',
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS),
  });

  return { options, challenge_id };
}

export async function verifyPasswordless(
  challengeId: string,
  response: AuthenticationResponseJSON,
  origin: string = DEFAULT_ORIGIN,
): Promise<{ userId: string }> {
  const challengeDoc = await MfaChallenge.findOneAndDelete({
    challenge_id: challengeId,
    type: 'passwordless',
    expires_at: { $gt: new Date() },
  });
  if (!challengeDoc) throw new Error('Challenge expiré ou invalide');

  // Find user by credential_id
  const credentialDoc = await MfaWebauthn.findOne({ credential_id: response.id });
  if (!credentialDoc) throw new Error('Clé non reconnue');

  const user = await User.findById(credentialDoc.user_id).select('status').lean();
  if (!user || ['suspended', 'deleted'].includes(user.status)) throw new Error('Compte désactivé');

  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challengeDoc.challenge,
    expectedOrigin: origin,
    expectedRPID: RP_ID,
    requireUserVerification: false,
    credential: {
      id: credentialDoc.credential_id,
      publicKey: Buffer.from(credentialDoc.public_key, 'base64url'),
      counter: credentialDoc.counter,
      transports: credentialDoc.transports as AuthenticatorTransportFuture[],
    },
  });

  if (!verification.verified) throw new Error('Vérification échouée');

  await MfaWebauthn.updateOne(
    { _id: credentialDoc._id },
    { counter: verification.authenticationInfo.newCounter },
  );

  return { userId: credentialDoc.user_id };
}

// ═══════════════════════════════════════════════════════════════
// MFA Pending Login
// ═══════════════════════════════════════════════════════════════

export async function createMFAPendingLogin(userId: string, methods: string[]): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');

  await MfaPendingLogin.create({
    token,
    user_id: userId,
    methods,
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS),
  });

  return token;
}

export async function consumeMFAPendingLogin(token: string) {
  const pending = await MfaPendingLogin.findOneAndDelete({
    token,
    expires_at: { $gt: new Date() },
  });
  if (!pending) throw new Error('Token MFA expiré ou invalide');
  return { user_id: pending.user_id, methods: pending.methods };
}

/**
 * Increment the failed attempt counter on a pending login.
 * If max attempts reached, deletes the token (forces re-login).
 * Returns { locked: true } if the token was deleted.
 */
export async function failMFAAttempt(token: string): Promise<{ locked: boolean; attempts: number }> {
  const pending = await MfaPendingLogin.findOneAndUpdate(
    { token, expires_at: { $gt: new Date() } },
    { $inc: { attempts: 1 } },
    { new: true },
  );
  if (!pending) throw new Error('Token MFA expiré ou invalide');

  if (pending.attempts >= pending.max_attempts) {
    await MfaPendingLogin.deleteOne({ _id: pending._id });
    return { locked: true, attempts: pending.attempts };
  }

  return { locked: false, attempts: pending.attempts };
}

/**
 * Peek at a pending login without consuming it.
 * Used by WebAuthn auth-options to resolve user_id from mfa_token.
 */
export async function peekMFAPendingLogin(token: string) {
  const pending = await MfaPendingLogin.findOne({
    token,
    expires_at: { $gt: new Date() },
  }).lean();
  if (!pending) throw new Error('Token MFA expiré ou invalide');
  return { user_id: pending.user_id, methods: pending.methods };
}

// ═══════════════════════════════════════════════════════════════
// MFA Status
// ═══════════════════════════════════════════════════════════════

export async function getMFAStatus(userId: string) {
  const [totpDoc, webauthnCount, totpPending] = await Promise.all([
    MfaTotp.findOne({ user_id: userId, verified: true }).select('backup_codes').lean(),
    MfaWebauthn.countDocuments({ user_id: userId }),
    MfaTotp.exists({ user_id: userId, verified: false }),
  ]);

  return {
    totp_enabled: !!totpDoc,
    totp_pending: !!totpPending,
    webauthn_count: webauthnCount,
    backup_codes_remaining: totpDoc?.backup_codes?.length ?? 0,
  };
}

/**
 * Get available MFA methods for a user.
 */
export async function getMFAMethods(userId: string): Promise<string[]> {
  const methods: string[] = [];

  const hasTotp = await MfaTotp.exists({ user_id: userId, verified: true });
  if (hasTotp) methods.push('totp');

  const hasWebauthn = await MfaWebauthn.exists({ user_id: userId });
  if (hasWebauthn) methods.push('passkey');

  return methods;
}

/**
 * Quick check if user has any MFA enabled.
 */
export async function userHasMFA(userId: string): Promise<boolean> {
  const methods = await getMFAMethods(userId);
  return methods.length > 0;
}

/**
 * Reset all MFA for a user (admin action or self-service with password confirm).
 */
export async function resetAllMFA(userId: string) {
  await Promise.all([
    MfaTotp.deleteMany({ user_id: userId }),
    MfaWebauthn.deleteMany({ user_id: userId }),
    MfaChallenge.deleteMany({ user_id: userId }),
    MfaPendingLogin.deleteMany({ user_id: userId }),
  ]);

  await User.updateOne({ _id: userId }, { mfa_enabled: false });

  await logActivity({
    action: 'auth.mfa_reset_all',
    actorId: userId,
    actorType: 'user',
    severity: 'critical',
  });
}

// ─── Helpers ────────────────────────────────────────────────

function generateBackupCodes(): { plainCodes: string[]; hashedCodes: string[] } {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No 0, O, 1, I (ambiguous)

  for (let i = 0; i < BACKUP_CODE_COUNT; i++) {
    let code = '';
    const bytes = crypto.randomBytes(BACKUP_CODE_LENGTH);
    for (let j = 0; j < BACKUP_CODE_LENGTH; j++) {
      code += chars[bytes[j]! % chars.length];
    }
    plainCodes.push(code);
    hashedCodes.push(crypto.createHash('sha256').update(code).digest('hex'));
  }

  return { plainCodes, hashedCodes };
}

/**
 * Update user.mfa_enabled based on remaining MFA methods.
 */
async function updateMfaEnabledStatus(userId: string) {
  const hasMfa = await userHasMFA(userId);
  await User.updateOne({ _id: userId }, { mfa_enabled: hasMfa });
}
