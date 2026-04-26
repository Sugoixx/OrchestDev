/**
 * Auth Routes — Notaly
 *
 * Public routes: login, register, passwordless, MFA verify, password reset
 * Protected routes: me, logout, MFA management, WebAuthn, sessions
 */

import { Router, type Response } from 'express';
import Expo from 'expo-server-sdk';
import { authMiddleware, verifyMFASetup, type AuthRequest } from '../../middleware/auth.js';
import User from '../../models/User.js';
import {
  authRateLimiter,
  registerRateLimiter,
  sensitiveOperationLimiter,
} from '../../middleware/rate-limit.js';

import {
  handleCheckEmail,
  handleLogin,
  handleRegister,
  handleRegisterPasskey,
  handleLogout,
  handleGetMe,
  handleMFAVerify,
  handleWebAuthnAuthOptions,
  handlePasswordlessOptions,
  handlePasswordlessVerify,
  handleForgotPassword,
  handleResetPassword,
  handleVerifyResetToken,
  handleTOTPSetup,
  handleTOTPVerifyAndEnable,
  handleTOTPDisable,
  handleRegenerateBackupCodes,
  handleWebAuthnRegisterOptions,
  handleWebAuthnRegister,
  handleWebAuthnList,
  handleWebAuthnRemove,
  handleGetMFAStatus,
  handleGetSessions,
  handleRevokeSession,
  handleRevokeAllSessions,
  handleGetDevices,
  handleRevokeDevice,
  handleRevokeAllDevices,
  handleConfirmIdentity,
  handleStepUpWebAuthnOptions,
  handleMobileBridgeInit,
  handleMobileBridgeInfo,
  handleMobileBridgeComplete,
  handleMobileBridgeExchange,
  handleMobileBridgeStatus,
  handleChangePassword,
  handleGetE2EEKey,
  handleSetE2EEKey,
  handleDeleteE2EEKey,
  // handleDeleteMe, // DEPRECATED: replaced by email confirmation flow via RGPD requests
  handleConfirmDelete,
} from './auth.controller.js';

const router = Router();
const MAX_PUSH_TOKENS_PER_USER = 3;

function maskToken(token: string): string {
  if (token.length <= 16) return token;
  return `${token.slice(0, 8)}...${token.slice(-8)}`;
}

// ─── Public Routes ──────────────────────────────────────────

router.post('/check-email', authRateLimiter, handleCheckEmail);
router.post('/login', authRateLimiter, handleLogin);
router.post('/register', registerRateLimiter, handleRegister);
router.post('/register-passkey', registerRateLimiter, handleRegisterPasskey);

// Passwordless (passkeys)
router.post('/passwordless/options', authRateLimiter, handlePasswordlessOptions);
router.post('/passwordless/verify', authRateLimiter, handlePasswordlessVerify);

// MFA verify (during login flow)
router.post('/mfa/verify', authRateLimiter, handleMFAVerify);
router.post('/mfa/webauthn/auth-options', authRateLimiter, handleWebAuthnAuthOptions);

// Password reset
router.post('/forgot-password', sensitiveOperationLimiter, handleForgotPassword);
router.post('/verify-reset-token', handleVerifyResetToken);
router.post('/reset-password', sensitiveOperationLimiter, handleResetPassword);

// Account deletion confirmation (public — token is the auth)
router.post('/confirm-delete', sensitiveOperationLimiter, handleConfirmDelete);

// ─── Mobile Bridge (Public, rate-limited) ───────────────────
// WebAuthn via system browser for mobile apps

router.post('/mobile-bridge/init', authRateLimiter, handleMobileBridgeInit);
router.get('/mobile-bridge/info/:bridgeId', authRateLimiter, handleMobileBridgeInfo);
router.post('/mobile-bridge/complete', authRateLimiter, handleMobileBridgeComplete);
router.post('/mobile-bridge/exchange', authRateLimiter, handleMobileBridgeExchange);
router.get('/mobile-bridge/status/:bridgeId', authRateLimiter, handleMobileBridgeStatus);

// ─── Protected Routes ───────────────────────────────────────

router.get('/me', authMiddleware, handleGetMe);
// DEPRECATED: Use POST /rgpd/requests { type: 'erasure' } → email confirmation flow instead
// router.delete('/me', authMiddleware, handleDeleteMe);
router.post('/logout', authMiddleware, handleLogout);

// Step-up authentication (re-verify identity for sensitive operations)
router.post('/confirm-identity', authMiddleware, sensitiveOperationLimiter, handleConfirmIdentity);
router.post('/confirm-identity/webauthn-options', authMiddleware, sensitiveOperationLimiter, handleStepUpWebAuthnOptions);

// ─── MFA Management (Protected) ─────────────────────────────
// These are allowed even when mfa_setup_required (see verifyMFASetup)

router.get('/mfa/status', authMiddleware, handleGetMFAStatus);
router.post('/mfa/totp/setup', authMiddleware, handleTOTPSetup);
router.post('/mfa/totp/verify', authMiddleware, handleTOTPVerifyAndEnable);
router.post('/mfa/totp/disable', authMiddleware, verifyMFASetup, handleTOTPDisable);
router.post('/mfa/totp/backup-codes', authMiddleware, verifyMFASetup, handleRegenerateBackupCodes);

router.post('/mfa/webauthn/register-options', authMiddleware, handleWebAuthnRegisterOptions);
router.post('/mfa/webauthn/register', authMiddleware, handleWebAuthnRegister);
router.get('/mfa/webauthn/credentials', authMiddleware, verifyMFASetup, handleWebAuthnList);
router.delete('/mfa/webauthn/credentials/:credentialId', authMiddleware, verifyMFASetup, handleWebAuthnRemove);

// ─── Password Change (Protected + MFA verified) ────────────

router.put('/password', authMiddleware, verifyMFASetup, sensitiveOperationLimiter, handleChangePassword);

// ─── Session Management (Protected + MFA verified) ──────────

router.get('/sessions', authMiddleware, verifyMFASetup, handleGetSessions);
router.delete('/sessions/:sessionId', authMiddleware, verifyMFASetup, handleRevokeSession);
router.delete('/sessions', authMiddleware, verifyMFASetup, handleRevokeAllSessions);

// ─── Trusted Devices (Protected + MFA verified) ─────────────

router.get('/devices', authMiddleware, verifyMFASetup, handleGetDevices);
router.delete('/devices/:deviceId', authMiddleware, verifyMFASetup, handleRevokeDevice);
router.delete('/devices', authMiddleware, verifyMFASetup, handleRevokeAllDevices);

// ─── E2EE Key Escrow (Protected) ────────────────────────────

router.get('/e2ee-key', authMiddleware, handleGetE2EEKey);
router.post('/e2ee-key', authMiddleware, handleSetE2EEKey);
router.delete('/e2ee-key', authMiddleware, handleDeleteE2EEKey);

// ─── Push Token (Protected) ─────────────────────────────────

router.post('/push-token', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { token, timezone } = req.body;
    console.info('[PUSH][AUTH] Incoming push token registration', {
      userId: req.userId,
      hasToken: typeof token === 'string' && token.length > 0,
      token: typeof token === 'string' ? maskToken(token) : null,
      timezone,
    });
    if (!token || typeof token !== 'string' || !Expo.isExpoPushToken(token)) {
      console.warn('[PUSH][AUTH] Invalid Expo token rejected', {
        userId: req.userId,
        token: typeof token === 'string' ? maskToken(token) : null,
      });
      res.status(400).json({ message: 'Token Expo invalide' });
      return;
    }

    const user = await User.findById(req.userId).select('pushTokens');
    if (!user) {
      console.warn('[PUSH][AUTH] User not found for push token registration', { userId: req.userId });
      res.status(404).json({ message: 'Utilisateur introuvable' });
      return;
    }

    // Keep newest tokens only (last write wins) to avoid unlimited growth in dev/reinstalls.
    const nextTokens = [...user.pushTokens.filter((t) => t !== token), token].slice(-MAX_PUSH_TOKENS_PER_USER);
    const updates: Record<string, unknown> = { $set: { pushTokens: nextTokens } };
    if (timezone && typeof timezone === 'string') {
      updates.$set = { ...(updates.$set as Record<string, unknown>), timezone };
    }
    await User.findByIdAndUpdate(req.userId, updates);
    console.info('[PUSH][AUTH] Push token saved', {
      userId: req.userId,
      token: maskToken(token),
      tokenCount: nextTokens.length,
      timezone: typeof timezone === 'string' ? timezone : null,
    });
    res.json({ message: 'Token enregistré', tokenCount: nextTokens.length });
  } catch (err) {
    console.error('[PUSH][AUTH] Push token registration failed', {
      userId: req.userId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.delete('/push-token', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { token } = req.body;
    if (!token || typeof token !== 'string') {
      res.status(400).json({ message: 'Token requis' });
      return;
    }
    await User.findByIdAndUpdate(req.userId, { $pull: { pushTokens: token } });
    console.info('[PUSH][AUTH] Push token removed', {
      userId: req.userId,
      token: maskToken(token),
    });
    res.json({ message: 'Token supprimé' });
  } catch (err) {
    console.error('[PUSH][AUTH] Push token removal failed', {
      userId: req.userId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// ─── User Preferences (Protected) ───────────────────────────

router.patch('/preferences', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const allowedPrefs = ['betaUpdates'] as const;
    const updates: Record<string, boolean> = {};

    for (const key of allowedPrefs) {
      if (typeof req.body[key] === 'boolean') {
        updates[key] = req.body[key];
      }
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ message: 'Aucune préférence valide fournie' });
      return;
    }

    await User.findByIdAndUpdate(req.userId, { $set: updates });
    res.json({ success: true, preferences: updates });
  } catch (err) {
    console.error('❌ Preferences update error:', err instanceof Error ? err.message : String(err));
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

export { router as authRoutes };
