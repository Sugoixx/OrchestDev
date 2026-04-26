/**
 * Auth Service — Notaly
 *
 * Core authentication logic: login, register, sessions, password reset.
 * Uses Mongoose models, integrates with logActivity() and encrypt().
 */

import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import User from '../../models/User.js';
import Session from '../../models/Session.js';
import PasswordResetToken from '../../models/PasswordResetToken.js';
import TrustedDevice from '../../models/TrustedDevice.js';
import { signJwt, getJwtExpirationMs } from '../../config/jwt.js';
import { AUTH_LEVEL_BY_ROLE } from '../../config/accessPolicies.js';
import { logActivity } from '../activity-logs/activity-log.service.js';
import { userHasMFA, getMFAMethods, createMFAPendingLogin } from './mfa.service';
import MfaWebauthn from '../../models/MfaWebauthn.js';
import { encrypt, decrypt, hashForSearch } from '../../shared/utils/encryption.js';

const BCRYPT_ROUNDS = 12;

// ─── Brute Force — Progressive Lockout ──────────────────────

/**
 * Progressive lockout durations based on failed attempts:
 *   1-4  → no lockout (just rate limiting)
 *   5    → 1 min
 *   6    → 5 min
 *   7    → 15 min
 *   8    → 30 min
 *   9    → 1 hour
 *   10+  → 2 hours
 */
export function calculateLockout(failedAttempts: number): Date | null {
  const lockoutMinutes: Record<number, number> = {
    5: 1,
    6: 5,
    7: 15,
    8: 30,
    9: 60,
  };

  if (failedAttempts < 5) return null;
  const minutes = lockoutMinutes[failedAttempts] ?? 120; // 10+ → 2 hours
  return new Date(Date.now() + minutes * 60 * 1000);
}

// ─── Session Management ─────────────────────────────────────

export async function createSession(
  userId: string,
  email: string,        // expects plaintext email
  role: string,
  ip: string,
  userAgent: string,
  mfaSetupRequired = false,
): Promise<{ session_id: string; token: string }> {
  const session_id = uuidv4();
  const expires_at = new Date(Date.now() + getJwtExpirationMs());

  await Session.create({
    session_id,
    user_id: userId,
    email: encrypt(email),  // encrypt before storing
    role,
    mfa_setup_required: mfaSetupRequired,
    ip,
    user_agent: userAgent,
    expires_at,
    revoked: false,
  });

  const token = signJwt({ user_id: userId, email, role, session_id });
  return { session_id, token };
}

export async function revokeSession(sessionId: string): Promise<void> {
  await Session.updateOne({ session_id: sessionId }, { revoked: true });
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string): Promise<number> {
  const filter: Record<string, any> = { user_id: userId, revoked: false };
  if (exceptSessionId) {
    filter.session_id = { $ne: exceptSessionId };
  }
  const result = await Session.updateMany(filter, { revoked: true });
  return result.modifiedCount;
}

export async function getActiveSessions(userId: string) {
  return Session.find({
    user_id: userId,
    revoked: false,
    expires_at: { $gt: new Date() },
  })
    .select('session_id ip user_agent created_at expires_at')
    .sort({ created_at: -1 })
    .lean();
}

export async function findValidSession(sessionId: string) {
  return Session.findOne({
    session_id: sessionId,
    revoked: false,
    expires_at: { $gt: new Date() },
  }).lean();
}

// ─── Check Email (2-step login) ─────────────────────────────

export async function checkEmail(email: string): Promise<{ methods: string[] }> {
  const methods: string[] = ['password']; // Always include to prevent enumeration

  const user = await User.findOne({
    email_hash: hashForSearch(email),
    status: { $nin: ['suspended', 'deleted'] },
  }).lean();

  if (!user) return { methods };

  // Check if user has any MFA methods enabled
  const mfaMethods = await getMFAMethods(String(user._id));
  if (mfaMethods.includes('totp')) methods.push('totp');
  if (mfaMethods.includes('passkey')) methods.push('passkey');

  return { methods };
}

// ─── Login ──────────────────────────────────────────────────

export interface LoginResult {
  success: boolean;
  // Direct login (no MFA)
  token?: string;
  user?: { _id: string; name: string; email: string; role: string };
  // MFA required
  mfa_required?: boolean;
  mfa_token?: string;
  methods?: string[];
  // MFA setup forced
  mfa_setup_required?: boolean;
}

export async function login(
  email: string,
  password: string,
  ip: string,
  userAgent: string,
  deviceFingerprint?: string,
): Promise<LoginResult> {
  // Generic error for all credential failures (prevent user enumeration)
  const GENERIC_ERROR = 'Identifiants incorrects';

  const user = await User.findOne({
    email_hash: hashForSearch(email),
    status: { $nin: ['suspended', 'deleted'] },
  });
  if (!user) throw new Error(GENERIC_ERROR);

  const userId = String(user._id);
  const plainEmail = decrypt(user.email); // decrypt for use in responses and session

  // ─── Account Lockout Check ──────────────────────────────
  if (user.locked_until && user.locked_until > new Date()) {
    const remainingSec = Math.ceil((user.locked_until.getTime() - Date.now()) / 1000);
    const remainingMin = Math.ceil(remainingSec / 60);

    await logActivity({
      action: 'auth.login_blocked_lockout',
      actorId: userId,
      actorType: 'user',
      severity: 'high',
      ip,
      details: { failed_attempts: user.failed_login_attempts, locked_until: user.locked_until },
    });

    throw new Error(`Compte temporairement verrouillé. Réessaie dans ${remainingMin} min.`);
  }

  // ─── Password Verification ──────────────────────────────
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    // Increment failed attempts + calculate progressive lockout
    const attempts = (user.failed_login_attempts || 0) + 1;
    const lockout = calculateLockout(attempts);

    await User.updateOne({ _id: user._id }, {
      failed_login_attempts: attempts,
      last_failed_login: new Date(),
      ...(lockout ? { locked_until: lockout } : {}),
    });

    await logActivity({
      action: 'auth.login_failed',
      actorId: userId,
      actorType: 'user',
      severity: attempts >= 5 ? 'high' : 'medium',
      ip,
      details: { reason: 'invalid_password', attempt: attempts, locked: !!lockout },
    });

    if (lockout) {
      const lockMinutes = Math.ceil((lockout.getTime() - Date.now()) / 60000);
      throw new Error(`Trop de tentatives. Compte verrouillé pour ${lockMinutes} min.`);
    }

    throw new Error(GENERIC_ERROR);
  }

  // ─── Reset failed attempts on successful login ──────────
  if (user.failed_login_attempts > 0) {
    await User.updateOne({ _id: user._id }, {
      failed_login_attempts: 0,
      locked_until: null,
      last_failed_login: null,
    });
  }

  const authLevel = AUTH_LEVEL_BY_ROLE[user.role];

  // Check if MFA is required for this role
  if (authLevel === 'mfa_required') {
    if (!user.mfa_enabled) {
      // MFA required but not set up → limited session for MFA setup
      const { token } = await createSession(userId, plainEmail, user.role, ip, userAgent, true);

      // Also flag user as needing MFA setup
      await User.updateOne({ _id: user._id }, { mfa_setup_required: true });

      await logActivity({
        action: 'auth.login_mfa_setup_required',
        actorId: userId,
        actorType: 'user',
        severity: 'medium',
        ip,
      });

      return {
        success: true,
        token,
        user: { _id: userId, name: user.name, email: plainEmail, role: user.role },
        mfa_setup_required: true,
      };
    }

    // MFA enabled → check trusted device first
    if (deviceFingerprint) {
      const trusted = await TrustedDevice.findOne({
        user_id: userId,
        fingerprint: deviceFingerprint,
        trusted_until: { $gt: new Date() },
      });
      if (trusted) {
        trusted.last_seen_at = new Date();
        trusted.ip = ip;
        await trusted.save();
        const { token } = await createSession(userId, plainEmail, user.role, ip, userAgent);
        await logActivity({
          action: 'auth.login_trusted_device',
          actorId: userId,
          actorType: 'user',
          severity: 'low',
          ip,
          details: { device: trusted.device_name },
        });
        return {
          success: true,
          token,
          user: { _id: userId, name: user.name, email: plainEmail, role: user.role },
        };
      }
    }

    // MFA enabled → require verification
    const methods = await getMFAMethods(userId);
    const mfa_token = await createMFAPendingLogin(userId, methods);

    await logActivity({
      action: 'auth.login_mfa_required',
      actorId: userId,
      actorType: 'user',
      severity: 'low',
      ip,
    });

    return {
      success: true,
      mfa_required: true,
      mfa_token,
      methods,
    };
  }

  // Check if user has ANY MFA method enabled (TOTP or WebAuthn) - even if not role-required
  const userHasMFAEnabled = await userHasMFA(userId);
  if (userHasMFAEnabled) {
    // Check trusted device first
    if (deviceFingerprint) {
      const trusted = await TrustedDevice.findOne({
        user_id: userId,
        fingerprint: deviceFingerprint,
        trusted_until: { $gt: new Date() },
      });
      if (trusted) {
        trusted.last_seen_at = new Date();
        trusted.ip = ip;
        await trusted.save();
        const { token } = await createSession(userId, plainEmail, user.role, ip, userAgent);
        await logActivity({
          action: 'auth.login_trusted_device',
          actorId: userId,
          actorType: 'user',
          severity: 'low',
          ip,
          details: { device: trusted.device_name },
        });
        return {
          success: true,
          token,
          user: { _id: userId, name: user.name, email: plainEmail, role: user.role },
        };
      }
    }

    const methods = await getMFAMethods(userId);
    const mfa_token = await createMFAPendingLogin(userId, methods);

    await logActivity({
      action: 'auth.login_mfa_required',
      actorId: userId,
      actorType: 'user',
      severity: 'low',
      ip,
    });

    return {
      success: true,
      mfa_required: true,
      mfa_token,
      methods,
    };
  }

  // No MFA required → direct session
  const { token } = await createSession(userId, plainEmail, user.role, ip, userAgent);

  await logActivity({
    action: 'auth.login_success',
    actorId: userId,
    actorType: 'user',
    severity: 'low',
    ip,
  });

  return {
    success: true,
    token,
    user: { _id: userId, name: user.name, email: plainEmail, role: user.role },
  };
}

// ─── Register ───────────────────────────────────────────────

export async function register(
  name: string,
  email: string,
  password: string,
  ip: string,
  userAgent: string,
) {
  const existing = await User.findOne({ email_hash: hashForSearch(email) });
  if (existing) {
    throw new Error('Cet email est déjà utilisé');
  }

  const hashed = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.create({
    name,
    email: encrypt(normalizedEmail),
    email_hash: hashForSearch(normalizedEmail),
    password: hashed,
    role: 'user',
  });

  const userId = String(user._id);
  const { token } = await createSession(userId, normalizedEmail, user.role, ip, userAgent);

  await logActivity({
    action: 'auth.register',
    actorId: userId,
    actorType: 'user',
    severity: 'low',
    ip,
    details: { email: normalizedEmail },
  });

  return {
    token,
    user: { _id: userId, name: user.name, email: normalizedEmail, role: user.role },
  };
}

// ─── Register Passkey (passwordless) ────────────────────────

export async function registerPasskey(
  name: string,
  email: string,
  ip: string,
  userAgent: string,
) {
  const existing = await User.findOne({ email_hash: hashForSearch(email) });
  if (existing) {
    throw new Error('Cet email est déjà utilisé');
  }

  // Generate random password — user won't know it, they use passkeys
  const randomPwd = crypto.randomBytes(32).toString('base64url');
  const hashed = await bcrypt.hash(randomPwd, BCRYPT_ROUNDS);
  const normalizedEmail = email.toLowerCase().trim();

  const user = await User.create({
    name,
    email: encrypt(normalizedEmail),
    email_hash: hashForSearch(normalizedEmail),
    password: hashed,
    role: 'user',
  });

  const userId = String(user._id);
  const { token } = await createSession(userId, normalizedEmail, user.role, ip, userAgent);

  await logActivity({
    action: 'auth.register_passkey',
    actorId: userId,
    actorType: 'user',
    severity: 'low',
    ip,
    details: { email: normalizedEmail },
  });

  return {
    token,
    user: { _id: userId, name: user.name, email: normalizedEmail, role: user.role },
  };
}

// ─── Complete MFA Login ─────────────────────────────────────

export async function completeMFALogin(
  userId: string,
  ip: string,
  userAgent: string,
) {
  const user = await User.findById(userId).select('-password');
  if (!user || ['suspended', 'deleted'].includes(user.status)) {
    throw new Error('Utilisateur non trouvé');
  }

  const plainEmail = decrypt(user.email);
  const { token } = await createSession(String(user._id), plainEmail, user.role, ip, userAgent);

  await logActivity({
    action: 'auth.login_mfa_success',
    actorId: String(user._id),
    actorType: 'user',
    severity: 'low',
    ip,
  });

  return {
    token,
    user: { _id: String(user._id), name: user.name, email: plainEmail, role: user.role },
  };
}

// ─── Password Reset ─────────────────────────────────────────

export async function requestPasswordReset(email: string, ip: string): Promise<string | null> {
  const user = await User.findOne({
    email_hash: hashForSearch(email),
    status: { $nin: ['suspended', 'deleted'] },
  });
  // Always return success to prevent user enumeration
  if (!user) return null;

  // Delete any existing reset tokens for this user
  await PasswordResetToken.deleteMany({ user_id: String(user._id) });

  // Generate secure token
  const rawToken = crypto.randomBytes(32).toString('hex');
  const token_hash = crypto.createHash('sha256').update(rawToken).digest('hex');

  await PasswordResetToken.create({
    token_hash,
    user_id: String(user._id),
    expires_at: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
  });

  await logActivity({
    action: 'auth.password_reset_requested',
    actorId: String(user._id),
    actorType: 'user',
    severity: 'medium',
    ip,
  });

  // Send password reset email
  const { sendEmail } = await import('../../shared/utils/email.js');
  const { resetPasswordEmail } = await import('../../shared/utils/email-templates.js');

  const baseUrl = process.env.CLIENT_URL || process.env.API_BASE_URL?.replace(/\/api$/, '') || 'http://localhost:5173';
  const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;
  const plainEmail = (await import('../../shared/utils/encryption.js')).decrypt(user.email);
  const html = resetPasswordEmail(user.name, resetUrl);

  await sendEmail(plainEmail, '🔐 Réinitialisation de votre mot de passe — Notaly', html);

  return rawToken;
}

export async function resetPassword(rawToken: string, newPassword: string, ip: string): Promise<void> {
  const token_hash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const resetToken = await PasswordResetToken.findOneAndDelete({
    token_hash,
    expires_at: { $gt: new Date() },
  });

  if (!resetToken) {
    throw new Error('Token invalide ou expiré');
  }

  const hashed = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await User.updateOne({ _id: resetToken.user_id }, { password: hashed });

  // Revoke all existing sessions
  await revokeAllSessions(resetToken.user_id);

  // Clean up any remaining reset tokens
  await PasswordResetToken.deleteMany({ user_id: resetToken.user_id });

  await logActivity({
    action: 'auth.password_reset_completed',
    actorId: resetToken.user_id,
    actorType: 'user',
    severity: 'high',
    ip,
  });
}

export async function verifyResetToken(rawToken: string): Promise<boolean> {
  const token_hash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const exists = await PasswordResetToken.exists({
    token_hash,
    expires_at: { $gt: new Date() },
  });
  return !!exists;
}

export async function adminResetPassword(userId: string, adminId: string, ip: string): Promise<void> {
  const user = await User.findById(userId);
  if (!user) throw new Error('Utilisateur non trouvé');
  if (user.status === 'deleted') throw new Error('Utilisateur supprimé');

  // Generate a random temporary password (12 chars, alphanumeric + special)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
  let tempPassword = '';
  const bytes = crypto.randomBytes(12);
  for (let i = 0; i < 12; i++) {
    tempPassword += chars[bytes[i] % chars.length];
  }

  // Hash and update password
  const hashed = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);
  await User.updateOne({ _id: userId }, { password: hashed });

  // Revoke all sessions
  await revokeAllSessions(userId);

  // Clean up any existing reset tokens
  await PasswordResetToken.deleteMany({ user_id: userId });

  // Send email with temp password
  const { sendEmail } = await import('../../shared/utils/email.js');
  const { adminResetPasswordEmail } = await import('../../shared/utils/email-templates.js');
  const plainEmail = (await import('../../shared/utils/encryption.js')).decrypt(user.email);
  const html = adminResetPasswordEmail(user.name, tempPassword);

  const sent = await sendEmail(plainEmail, '🔐 Votre mot de passe a été réinitialisé — Notaly', html);
  if (!sent) throw new Error('Impossible d\'envoyer l\'email. Vérifiez la configuration Resend.');

  await logActivity({
    action: 'admin.password_reset',
    actorId: adminId,
    actorType: 'admin',
    severity: 'high',
    ip,
    details: { reason: 'Admin-initiated password reset', targetId: userId, targetType: 'user' },
  });
}

// ─── Trusted Devices ────────────────────────────────────────

const TRUST_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export async function trustDevice(
  userId: string,
  fingerprint: string,
  deviceName: string,
  ip: string,
): Promise<void> {
  await TrustedDevice.findOneAndUpdate(
    { user_id: userId, fingerprint },
    {
      user_id: userId,
      fingerprint,
      device_name: deviceName || 'Appareil inconnu',
      trusted_until: new Date(Date.now() + TRUST_DURATION_MS),
      last_seen_at: new Date(),
      ip,
    },
    { upsert: true, new: true },
  );
}

export async function getUserDevices(userId: string) {
  return TrustedDevice.find({ user_id: userId })
    .sort({ last_seen_at: -1 })
    .lean();
}

export async function revokeDevice(userId: string, deviceId: string): Promise<boolean> {
  const result = await TrustedDevice.deleteOne({ _id: deviceId, user_id: userId });
  return result.deletedCount > 0;
}

export async function revokeAllDevices(userId: string): Promise<number> {
  const result = await TrustedDevice.deleteMany({ user_id: userId });
  return result.deletedCount;
}
