/**
 * Auth Controller — Notaly
 *
 * Request handlers for all auth endpoints.
 * Sets httpOnly cookies for web clients, returns token in body for mobile.
 */

import type { Request, Response } from 'express';
import type { AuthRequest } from '../../middleware/auth.js';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import {
  login,
  register,
  registerPasskey,
  completeMFALogin,
  requestPasswordReset,
  resetPassword,
  verifyResetToken,
  revokeSession,
  revokeAllSessions,
  getActiveSessions,
  checkEmail,
  calculateLockout,
  trustDevice,
  getUserDevices,
  revokeDevice,
  revokeAllDevices,
} from './auth.service.js';
import {
  setupTOTP,
  verifyAndEnableTOTP,
  validateTOTP,
  disableTOTP,
  regenerateBackupCodes,
  generateWebAuthnRegistrationOpts,
  verifyWebAuthnRegistration,
  generateWebAuthnAuthOpts,
  verifyWebAuthnAuth,
  listWebAuthnCredentials,
  removeWebAuthnCredential,
  generatePasswordlessOptions,
  verifyPasswordless,
  consumeMFAPendingLogin,
  failMFAAttempt,
  peekMFAPendingLogin,
  getMFAStatus,
  getClientOrigin,
} from './mfa.service.js';
import {
  LoginSchema,
  RegisterSchema,
  RegisterPasskeySchema,
  CheckEmailSchema,
  MFAVerifySchema,
  TOTPVerifySchema,
  WebAuthnRegisterSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  VerifyResetTokenSchema,
  MobileBridgeInitSchema,
  MobileBridgeCompleteSchema,
  MobileBridgeExchangeSchema,
  ChangePasswordSchema,
} from './auth.schema.js';
import { getJwtExpirationMs } from '../../config/jwt.js';
import User from '../../models/User.js';
import Session from '../../models/Session.js';
import { decrypt } from '../../shared/utils/encryption.js';
import { anonymizeEntity } from '../rgpd/rgpd.service.js';
import { logActivity } from '../activity-logs/activity-log.service.js';
import AppConfig from '../../models/AppConfig.js';
import { verifyDeletionToken } from '../../services/account-deletion.service.js';
import {
  initBridge,
  getBridgeInfo,
  completeBridge,
  exchangeCode,
  getBridgeStatus,
} from './mobile-bridge.service.js';

// ═══════════════════════════════════════════════════════════════
// Step-up Authentication
// ═══════════════════════════════════════════════════════════════

/**
 * POST /auth/confirm-identity
 * Re-authenticate an already-logged-in user for sensitive operations (E2EE key export, decrypt-all…).
 * Accepts password, TOTP code, or WebAuthn assertion — never combined.
 */
export async function handleConfirmIdentity(req: AuthRequest, res: Response) {
  const { type, password, code, challenge_id, response } = req.body;

  if (!type || !['password', 'totp', 'webauthn'].includes(type)) {
    res.status(400).json({ success: false, message: 'type requis: "password", "totp" ou "webauthn"' });
    return;
  }

  try {
    if (type === 'password') {
      if (!password || typeof password !== 'string') {
        res.status(400).json({ success: false, message: 'Mot de passe requis' });
        return;
      }
      const user = await User.findById(req.userId).select('+password');
      if (!user) {
        res.status(401).json({ success: false, message: 'Identifiants invalides' });
        return;
      }
      const valid = await bcrypt.compare(password, user.password);
      if (!valid) {
        await logActivity({
          action: 'auth.confirm_identity_failed',
          actorId: String(req.userId),
          actorType: 'user',
          severity: 'medium',
          ip: getClientIp(req),
          details: { type: 'password' },
        });
        res.status(401).json({ success: false, message: 'Mot de passe incorrect' });
        return;
      }
    } else if (type === 'totp') {
      if (!code || typeof code !== 'string') {
        res.status(400).json({ success: false, message: 'Code MFA requis' });
        return;
      }
      const valid = await validateTOTP(String(req.userId), code);
      if (!valid) {
        await logActivity({
          action: 'auth.confirm_identity_failed',
          actorId: String(req.userId),
          actorType: 'user',
          severity: 'medium',
          ip: getClientIp(req),
          details: { type: 'totp' },
        });
        res.status(401).json({ success: false, message: 'Code MFA invalide' });
        return;
      }
    } else {
      // type === 'webauthn'
      if (!challenge_id || !response) {
        res.status(400).json({ success: false, message: 'challenge_id et response requis pour WebAuthn' });
        return;
      }
      const origin = getClientOrigin(req);
      const valid = await verifyWebAuthnAuth(String(req.userId), challenge_id, response, origin);
      if (!valid) {
        await logActivity({
          action: 'auth.confirm_identity_failed',
          actorId: String(req.userId),
          actorType: 'user',
          severity: 'medium',
          ip: getClientIp(req),
          details: { type: 'webauthn' },
        });
        res.status(401).json({ success: false, message: 'Authentification WebAuthn échouée' });
        return;
      }
    }

    await logActivity({
      action: 'auth.confirm_identity_success',
      actorId: String(req.userId),
      actorType: 'user',
      severity: 'low',
      ip: getClientIp(req),
      details: { type },
    });

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * POST /auth/confirm-identity/webauthn-options
 * Generate WebAuthn authentication options for step-up identity confirmation.
 * Unlike /mfa/webauthn/auth-options, this uses the authenticated userId (not mfa_token).
 */
export async function handleStepUpWebAuthnOptions(req: AuthRequest, res: Response) {
  try {
    const origin = getClientOrigin(req);
    const result = await generateWebAuthnAuthOpts(String(req.userId), origin);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// ─── Cookie Helper ──────────────────────────────────────────

const COOKIE_NAME = 'session_token';

function setSessionCookie(res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: getJwtExpirationMs(),
  });
}

function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

function getClientIp(req: AuthRequest): string {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '';
}

// ═══════════════════════════════════════════════════════════════
// Check Email / Login / Register / Logout
// ═══════════════════════════════════════════════════════════════

/** POST /auth/check-email */
export async function handleCheckEmail(req: AuthRequest, res: Response) {
  const parsed = CheckEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    const result = await checkEmail(parsed.data.email);
    res.json({ success: true, methods: result.methods });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** POST /auth/login */
export async function handleLogin(req: AuthRequest, res: Response) {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';
    const result = await login(parsed.data.email, parsed.data.password, ip, userAgent, parsed.data.device_fingerprint);

    if (result.mfa_required) {
      res.json({
        success: true,
        mfa_required: true,
        mfa_token: result.mfa_token,
        methods: result.methods,
      });
      return;
    }

    if (result.token) {
      setSessionCookie(res, result.token);
    }

    res.json({
      success: true,
      token: result.token, // For mobile clients using Bearer
      user: result.user,
      mfa_setup_required: result.mfa_setup_required || false,
    });
  } catch (err: any) {
    res.status(401).json({ success: false, message: err.message });
  }
}

/** POST /auth/register */
export async function handleRegister(req: AuthRequest, res: Response) {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  // Check if registration is enabled
  const config = await AppConfig.getConfig();
  if (config.features?.registrationEnabled === false) {
    res.status(403).json({ success: false, message: 'Les inscriptions sont actuellement fermées.' });
    return;
  }

  try {
    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';
    const result = await register(
      parsed.data.name,
      parsed.data.email,
      parsed.data.password,
      ip,
      userAgent,
    );

    setSessionCookie(res, result.token);

    res.status(201).json({
      success: true,
      token: result.token, // For mobile
      user: result.user,
    });
  } catch (err: any) {
    const status = err.message.includes('déjà utilisé') ? 409 : 500;
    res.status(status).json({ success: false, message: err.message });
  }
}

/** POST /auth/register-passkey — Passwordless registration */
export async function handleRegisterPasskey(req: AuthRequest, res: Response) {
  const parsed = RegisterPasskeySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  // Check if registration is enabled
  const config = await AppConfig.getConfig();
  if (config.features?.registrationEnabled === false) {
    res.status(403).json({ success: false, message: 'Les inscriptions sont actuellement fermées.' });
    return;
  }

  try {
    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';
    const result = await registerPasskey(
      parsed.data.name,
      parsed.data.email,
      ip,
      userAgent,
    );

    setSessionCookie(res, result.token);

    res.status(201).json({
      success: true,
      token: result.token,
      user: result.user,
    });
  } catch (err: any) {
    const status = err.message.includes('déjà utilisé') ? 409 : 500;
    res.status(status).json({ success: false, message: err.message });
  }
}

/** POST /auth/logout */
export async function handleLogout(req: AuthRequest, res: Response) {
  try {
    if (req.currentUser?.session_id) {
      await revokeSession(req.currentUser.session_id);
    }
    clearSessionCookie(res);
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}

/** GET /auth/me */
export async function handleGetMe(req: AuthRequest, res: Response) {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) {
      res.status(404).json({ success: false, message: 'Utilisateur non trouvé' });
      return;
    }
    res.json({
      success: true,
      user: {
        _id: user._id,
        name: user.name,
        email: decrypt(user.email),
        role: user.role,
        mfa_enabled: user.mfa_enabled,
        mfa_setup_required: user.mfa_setup_required,
        aiConsented: user.aiConsented ?? false,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}

/** DELETE /auth/me — Immediate account deletion (deprecated — use email confirmation flow) */
export async function handleDeleteMe(req: AuthRequest, res: Response) {
  try {
    const userId = String(req.userId);

    // Revoke all sessions first
    await Session.deleteMany({ user_id: userId });

    // Anonymize all user data (RGPD)
    await anonymizeEntity(userId, 'user_requested_deletion', userId);

    await logActivity({
      action: 'auth.account_deleted',
      actorId: userId,
      actorType: 'user',
      severity: 'high',
      ip: getClientIp(req),
      details: { reason: 'self_deletion' },
    });

    clearSessionCookie(res);
    res.json({ success: true, message: 'Compte supprimé' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** POST /auth/confirm-delete — Confirm account deletion via email token */
export async function handleConfirmDelete(req: Request, res: Response) {
  const { token } = req.body as { token?: string };

  if (!token || typeof token !== 'string' || token.length < 10) {
    res.status(400).json({ success: false, message: 'Token manquant ou invalide' });
    return;
  }

  try {
    const result = await verifyDeletionToken(token);
    if (!result) {
      res.status(400).json({ success: false, message: 'Lien expiré ou déjà utilisé' });
      return;
    }

    const { userId, rgpdRequestId } = result;

    // Mark user as pending_deletion
    const user = await User.findById(userId);
    if (!user || user.status === 'deleted') {
      res.status(404).json({ success: false, message: 'Compte introuvable ou déjà supprimé' });
      return;
    }

    user.status = 'pending_deletion';
    await user.save();

    // Update RGPD request to in_progress
    const db = mongoose.connection.db!;
    await db.collection('rgpd_requests').updateOne(
      { requestId: rgpdRequestId },
      { $set: { status: 'in_progress', updatedAt: new Date().toISOString() } },
    );

    // Revoke all sessions → immediate logout
    await Session.deleteMany({ user_id: userId });

    await logActivity({
      action: 'auth.account_deletion_confirmed',
      actorId: userId,
      actorType: 'user',
      severity: 'high',
      details: { rgpdRequestId },
    });

    // Clear cookie if present
    clearSessionCookie(res);

    res.json({ success: true, message: 'Suppression confirmée. Votre compte sera traité sous peu.' });
  } catch (err: any) {
    console.error('[ConfirmDelete] Error:', err.message);
    res.status(500).json({ success: false, message: 'Erreur serveur' });
  }
}

// ═══════════════════════════════════════════════════════════════
// MFA Verify (Login flow)
// ═══════════════════════════════════════════════════════════════

/** POST /auth/mfa/verify */
export async function handleMFAVerify(req: AuthRequest, res: Response) {
  const parsed = MFAVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    const { mfa_token, method, code, response } = parsed.data;

    // Peek at pending login (don't consume yet — allow retries)
    const pending = await peekMFAPendingLogin(mfa_token);

    let verified = false;

    if (method === 'totp' && code) {
      verified = await validateTOTP(pending.user_id, code);
    } else if ((method === 'webauthn' || method === 'passkey') && response) {
      // WebAuthn MFA verification needs a challenge_id from a prior /mfa/webauthn/auth-options call
      // The challenge_id is embedded in the mfa flow
      if (!response.challenge_id) {
        res.status(400).json({ success: false, message: 'challenge_id requis pour WebAuthn' });
        return;
      }
      const origin = getClientOrigin(req);
      verified = await verifyWebAuthnAuth(pending.user_id, response.challenge_id, response, origin);
    }

    if (!verified) {
      // Track failed attempt — may lock (delete) the token
      const { locked, attempts } = await failMFAAttempt(mfa_token);
      const ip = getClientIp(req);

      await logActivity({
        action: 'auth.mfa_verify_failed',
        actorId: pending.user_id,
        actorType: 'user',
        severity: locked ? 'high' : 'medium',
        ip,
        details: { method, attempt: attempts, locked },
      });

      if (locked) {
        // Also increment user-level failed attempts (triggers account lockout)
        const user = await User.findById(pending.user_id);
        if (user) {
          const userAttempts = (user.failed_login_attempts || 0) + 1;
          const lockout = calculateLockout(userAttempts);
          await User.updateOne({ _id: user._id }, {
            failed_login_attempts: userAttempts,
            last_failed_login: new Date(),
            ...(lockout ? { locked_until: lockout } : {}),
          });
        }

        res.status(401).json({
          success: false,
          message: 'Trop de tentatives MFA. Reconnecte-toi.',
          mfa_locked: true,
        });
        return;
      }

      res.status(401).json({
        success: false,
        message: 'Code MFA invalide',
        attempts_remaining: 5 - attempts,
      });
      return;
    }

    // ─── Success: consume the token (atomic delete) ─────────
    await consumeMFAPendingLogin(mfa_token);

    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';
    const result = await completeMFALogin(pending.user_id, ip, userAgent);

    // Trust device if requested
    if (parsed.data.trust_device && parsed.data.device_fingerprint) {
      await trustDevice(
        pending.user_id,
        parsed.data.device_fingerprint,
        parsed.data.device_name || userAgent.slice(0, 100),
        ip,
      );
    }

    setSessionCookie(res, result.token);

    res.json({
      success: true,
      token: result.token,
      user: result.user,
    });
  } catch (err: any) {
    res.status(401).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// Passwordless
// ═══════════════════════════════════════════════════════════════

/** POST /auth/passwordless/options */
export async function handlePasswordlessOptions(req: AuthRequest, res: Response) {
  try {
    const origin = getClientOrigin(req);
    const result = await generatePasswordlessOptions(origin);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** POST /auth/passwordless/verify */
export async function handlePasswordlessVerify(req: AuthRequest, res: Response) {
  try {
    const { challenge_id, response } = req.body;
    if (!challenge_id || !response) {
      res.status(400).json({ success: false, message: 'challenge_id et response requis' });
      return;
    }

    const origin = getClientOrigin(req);
    const { userId } = await verifyPasswordless(challenge_id, response, origin);

    const ip = getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';
    const result = await completeMFALogin(userId, ip, userAgent);

    setSessionCookie(res, result.token);

    res.json({
      success: true,
      token: result.token,
      user: result.user,
    });
  } catch (err: any) {
    res.status(401).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// Password Reset
// ═══════════════════════════════════════════════════════════════

/** POST /auth/forgot-password */
export async function handleForgotPassword(req: AuthRequest, res: Response) {
  const parsed = ForgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    const ip = getClientIp(req);
    await requestPasswordReset(parsed.data.email, ip);
    // Always return success to prevent user enumeration
    res.json({ success: true, message: 'Si cet email existe, un lien de réinitialisation a été envoyé' });
  } catch {
    res.json({ success: true, message: 'Si cet email existe, un lien de réinitialisation a été envoyé' });
  }
}

/** POST /auth/reset-password */
export async function handleResetPassword(req: AuthRequest, res: Response) {
  const parsed = ResetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    const ip = getClientIp(req);
    await resetPassword(parsed.data.token, parsed.data.password, ip);
    res.json({ success: true, message: 'Mot de passe réinitialisé' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** POST /auth/verify-reset-token */
export async function handleVerifyResetToken(req: AuthRequest, res: Response) {
  const parsed = VerifyResetTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    const valid = await verifyResetToken(parsed.data.token);
    res.json({ success: true, valid });
  } catch {
    res.json({ success: true, valid: false });
  }
}

// ═══════════════════════════════════════════════════════════════
// TOTP Management (Protected)
// ═══════════════════════════════════════════════════════════════

/** POST /auth/mfa/totp/setup */
export async function handleTOTPSetup(req: AuthRequest, res: Response) {
  try {
    const result = await setupTOTP(req.userId!);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** POST /auth/mfa/totp/verify */
export async function handleTOTPVerifyAndEnable(req: AuthRequest, res: Response) {
  const parsed = TOTPVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    await verifyAndEnableTOTP(req.userId!, parsed.data.code);
    res.json({ success: true, message: 'TOTP activé' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** POST /auth/mfa/totp/disable */
export async function handleTOTPDisable(req: AuthRequest, res: Response) {
  try {
    await disableTOTP(req.userId!);
    res.json({ success: true, message: 'TOTP désactivé' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** POST /auth/mfa/totp/backup-codes */
export async function handleRegenerateBackupCodes(req: AuthRequest, res: Response) {
  try {
    const codes = await regenerateBackupCodes(req.userId!);
    res.json({ success: true, data: { backupCodes: codes } });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// WebAuthn Management (Protected)
// ═══════════════════════════════════════════════════════════════

/** POST /auth/mfa/webauthn/register-options */
export async function handleWebAuthnRegisterOptions(req: AuthRequest, res: Response) {
  try {
    const origin = getClientOrigin(req);
    const result = await generateWebAuthnRegistrationOpts(req.userId!, origin);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** POST /auth/mfa/webauthn/register */
export async function handleWebAuthnRegister(req: AuthRequest, res: Response) {
  const parsed = WebAuthnRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: parsed.error.flatten() });
    return;
  }

  try {
    const { challenge_id } = req.body;
    if (!challenge_id) {
      res.status(400).json({ success: false, message: 'challenge_id requis' });
      return;
    }

    const origin = getClientOrigin(req);
    const result = await verifyWebAuthnRegistration(
      req.userId!,
      challenge_id,
      parsed.data.response,
      parsed.data.device_name,
      origin,
    );
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** GET /auth/mfa/webauthn/credentials */
export async function handleWebAuthnList(req: AuthRequest, res: Response) {
  try {
    const credentials = await listWebAuthnCredentials(req.userId!);
    res.json({ success: true, data: credentials });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** DELETE /auth/mfa/webauthn/credentials/:credentialId */
export async function handleWebAuthnRemove(req: AuthRequest, res: Response) {
  try {
    const credentialId = req.params.credentialId as string;
    if (!credentialId) {
      res.status(400).json({ success: false, message: 'credentialId requis' });
      return;
    }
    await removeWebAuthnCredential(req.userId!, credentialId);
    res.json({ success: true, message: 'Clé supprimée' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** POST /auth/mfa/webauthn/auth-options — Get WebAuthn auth options for MFA verify */
export async function handleWebAuthnAuthOptions(req: AuthRequest, res: Response) {
  try {
    // Resolve user_id from mfa_token (pending login) without consuming it
    const { mfa_token } = req.body;
    if (!mfa_token) {
      res.status(400).json({ success: false, message: 'mfa_token requis' });
      return;
    }
    const { user_id } = await peekMFAPendingLogin(mfa_token);
    const origin = getClientOrigin(req);
    const result = await generateWebAuthnAuthOpts(user_id, origin);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// MFA Status (Protected)
// ═══════════════════════════════════════════════════════════════

/** GET /auth/mfa/status */
export async function handleGetMFAStatus(req: AuthRequest, res: Response) {
  try {
    const status = await getMFAStatus(req.userId!);
    res.json({ success: true, data: status });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// Session Management (Protected)
// ═══════════════════════════════════════════════════════════════

/** GET /auth/sessions */
export async function handleGetSessions(req: AuthRequest, res: Response) {
  try {
    const sessions = await getActiveSessions(req.userId!);
    res.json({
      success: true,
      data: sessions,
      current_session_id: req.currentUser?.session_id,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** DELETE /auth/sessions/:sessionId */
export async function handleRevokeSession(req: AuthRequest, res: Response) {
  try {
    const sessionId = req.params.sessionId as string;
    if (!sessionId) {
      res.status(400).json({ success: false, message: 'sessionId requis' });
      return;
    }
    await revokeSession(sessionId);
    res.json({ success: true, message: 'Session révoquée' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** DELETE /auth/sessions */
export async function handleRevokeAllSessions(req: AuthRequest, res: Response) {
  try {
    const count = await revokeAllSessions(req.userId!, req.currentUser?.session_id);
    res.json({ success: true, message: `${count} session(s) révoquée(s)` });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// Trusted Devices
// ═══════════════════════════════════════════════════════════════

/** GET /auth/devices — List trusted devices */
export async function handleGetDevices(req: AuthRequest, res: Response) {
  try {
    const devices = await getUserDevices(req.userId!);
    res.json({ success: true, devices });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** DELETE /auth/devices/:deviceId — Revoke a trusted device */
export async function handleRevokeDevice(req: AuthRequest, res: Response) {
  try {
    const deleted = await revokeDevice(req.userId!, req.params.deviceId as string);
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Appareil non trouvé' });
      return;
    }
    await logActivity({
      action: 'auth.device_revoked',
      actorId: req.userId!,
      actorType: 'user',
      severity: 'medium',
      ip: getClientIp(req),
      details: { deviceId: req.params.deviceId as string },
    });
    res.json({ success: true, message: 'Appareil révoqué' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/** DELETE /auth/devices — Revoke all trusted devices */
export async function handleRevokeAllDevices(req: AuthRequest, res: Response) {
  try {
    const count = await revokeAllDevices(req.userId!);
    await logActivity({
      action: 'auth.all_devices_revoked',
      actorId: req.userId!,
      actorType: 'user',
      severity: 'medium',
      ip: getClientIp(req),
      details: { count },
    });
    res.json({ success: true, message: `${count} appareil(s) révoqué(s)` });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// Mobile Bridge — WebAuthn via System Browser
// ═══════════════════════════════════════════════════════════════

/** POST /auth/mobile-bridge/init — Create a bridge session for mobile WebAuthn */
export async function handleMobileBridgeInit(req: AuthRequest, res: Response) {
  try {
    const parsed = MobileBridgeInitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: parsed.error.errors[0]?.message });
      return;
    }
    const origin = getClientOrigin(req);
    const result = await initBridge({ ...parsed.data, origin });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** GET /auth/mobile-bridge/info/:bridgeId — Get bridge info for browser page */
export async function handleMobileBridgeInfo(req: AuthRequest, res: Response) {
  try {
    const bridgeId = req.params.bridgeId as string;
    if (!bridgeId) {
      res.status(400).json({ success: false, message: 'bridge_id requis' });
      return;
    }
    const origin = getClientOrigin(req);
    const info = await getBridgeInfo(bridgeId, origin);
    res.json({ success: true, ...info });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** POST /auth/mobile-bridge/complete — Browser sends WebAuthn response */
export async function handleMobileBridgeComplete(req: AuthRequest, res: Response) {
  try {
    const parsed = MobileBridgeCompleteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: parsed.error.errors[0]?.message });
      return;
    }
    const origin = getClientOrigin(req);
    const result = await completeBridge({
      bridge_id: parsed.data.bridge_id,
      challenge_id: parsed.data.challenge_id,
      webauthn_response: parsed.data.webauthn_response,
      device_name: parsed.data.device_name,
      origin,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** POST /auth/mobile-bridge/exchange — Mobile exchanges code for session token */
export async function handleMobileBridgeExchange(req: AuthRequest, res: Response) {
  try {
    const parsed = MobileBridgeExchangeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: parsed.error.errors[0]?.message });
      return;
    }
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '';
    const userAgent = req.headers['user-agent'] || '';
    const result = await exchangeCode({ ...parsed.data, ip, userAgent });

    // Set cookie for web clients (mobile will use the token in body)
    setSessionCookie(res, result.token);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

/** GET /auth/mobile-bridge/status/:bridgeId — Polling fallback for mobile */
export async function handleMobileBridgeStatus(req: AuthRequest, res: Response) {
  try {
    const bridgeId = req.params.bridgeId as string;
    if (!bridgeId) {
      res.status(400).json({ success: false, message: 'bridge_id requis' });
      return;
    }
    const status = await getBridgeStatus(bridgeId);
    res.json({ success: true, ...status });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// ═══════════════════════════════════════════════════════════════
// Password Change
// ═══════════════════════════════════════════════════════════════

/** PUT /auth/password — Change account password (requires current password). */
export async function handleChangePassword(req: AuthRequest, res: Response) {
  try {
    const parsed = ChangePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.errors[0]?.message || 'Données invalides' });
      return;
    }
    const { currentPassword, newPassword } = parsed.data;

    const user = await User.findById(req.userId);
    if (!user) {
      res.status(404).json({ message: 'Utilisateur non trouvé' });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) {
      res.status(401).json({ message: 'Mot de passe actuel incorrect' });
      return;
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();

    await logActivity({
      action: 'password_changed',
      actorId: String(req.userId!),
      actorType: 'user',
      ip: getClientIp(req),
    });

    res.json({ message: 'Mot de passe mis à jour' });
  } catch (err) {
    console.error('❌ Password change error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ message: 'Erreur serveur' });
  }
}

// ═══════════════════════════════════════════════════════════════
// E2EE Key Escrow
// ═══════════════════════════════════════════════════════════════

/** GET /auth/e2ee-key — Retrieve the server-stored wrapped E2EE key (if any) */
export async function handleGetE2EEKey(req: AuthRequest, res: Response) {
  try {
    const user = await User.findById(req.userId).select('e2ee_wrapped_key');
    if (!user) {
      res.status(404).json({ message: 'Utilisateur non trouvé' });
      return;
    }
    res.json({ data: user.e2ee_wrapped_key || null });
  } catch {
    res.status(500).json({ message: 'Erreur serveur' });
  }
}

/** POST /auth/e2ee-key — Store or replace the wrapped E2EE key */
export async function handleSetE2EEKey(req: AuthRequest, res: Response) {
  try {
    const { salt, iv, key, fingerprint } = req.body;
    if (!salt || !iv || !key || typeof salt !== 'string' || typeof iv !== 'string' || typeof key !== 'string') {
      res.status(400).json({ message: 'Champs salt, iv et key requis (base64url)' });
      return;
    }
    if (salt.length < 10 || iv.length < 10 || key.length < 10) {
      res.status(400).json({ message: 'Valeurs invalides' });
      return;
    }
    const wrappedKey: Record<string, string> = { salt, iv, key };
    if (fingerprint && typeof fingerprint === 'string') wrappedKey.fingerprint = fingerprint;
    await User.findByIdAndUpdate(req.userId, {
      $set: { e2ee_wrapped_key: wrappedKey },
    });
    res.json({ message: 'Clé stockée sur le serveur' });
  } catch (err) {
    console.error('❌ E2EE key store error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ message: 'Erreur serveur' });
  }
}

/** DELETE /auth/e2ee-key — Remove the server-stored wrapped key */
export async function handleDeleteE2EEKey(req: AuthRequest, res: Response) {
  try {
    await User.findByIdAndUpdate(req.userId, { $set: { e2ee_wrapped_key: null } });
    res.json({ message: 'Clé supprimée du serveur' });
  } catch {
    res.status(500).json({ message: 'Erreur serveur' });
  }
}
