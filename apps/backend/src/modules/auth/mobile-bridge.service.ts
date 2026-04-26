/**
 * Mobile Bridge Service — Notaly
 *
 * Implements a PKCE-based browser bridge for WebAuthn ceremonies on mobile.
 * Flow: Mobile → init bridge → open system browser → WebAuthn ceremony → deep link callback → exchange code for token.
 *
 * Security:
 * - PKCE (S256) prevents authorization code interception
 * - Authorization codes are one-time use (findOneAndUpdate with status check)
 * - Bridge sessions expire after 5 minutes, codes after 60 seconds
 * - No session token or credentials leak to the browser page
 */

import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import MobileBridgeSession from '../../models/MobileBridgeSession.js';
import {
  generateWebAuthnAuthOpts,
  verifyWebAuthnAuth,
  generateWebAuthnRegistrationOpts,
  verifyWebAuthnRegistration,
  peekMFAPendingLogin,
  consumeMFAPendingLogin,
} from './mfa.service.js';
import { createSession, completeMFALogin } from './auth.service.js';
import { logActivity } from '../activity-logs/activity-log.service.js';
import { verifyJwt } from '../../config/jwt.js';
import Session from '../../models/Session.js';
import User from '../../models/User.js';
import { hashForSearch } from '../../shared/utils/encryption.js';

const BRIDGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CODE_TTL_MS = 60 * 1000; // 60 seconds

// ─── Init Bridge ────────────────────────────────────────────

export interface InitBridgeParams {
  action: 'mfa-verify' | 'webauthn-register' | 'webauthn-login';
  code_challenge: string;
  code_challenge_method: 'S256';
  origin: string;
  mfa_token?: string;
  session_token?: string;
  email?: string;
}

/**
 * Create a bridge session. Mobile calls this before opening the browser.
 * - For mfa-verify: requires mfa_token (from pending login)
 * - For webauthn-register: requires session_token (authenticated user)
 * - For webauthn-login: requires email (passwordless login via passkey)
 */
export async function initBridge(params: InitBridgeParams): Promise<{ bridge_id: string }> {
  const { action, code_challenge, code_challenge_method, origin, mfa_token, session_token, email } = params;

  let user_id: string;

  if (action === 'mfa-verify') {
    if (!mfa_token) throw new Error('mfa_token requis pour mfa-verify');
    // Peek at the pending login to get user_id (does NOT consume)
    const pending = await peekMFAPendingLogin(mfa_token);
    user_id = pending.user_id;
  } else if (action === 'webauthn-register') {
    if (!session_token) throw new Error('session_token requis pour webauthn-register');
    // Validate the JWT token and verify session is active
    let decoded: any;
    try {
      decoded = verifyJwt(session_token);
    } catch {
      throw new Error('Token invalide ou expiré');
    }
    const session = await Session.findOne({
      session_id: decoded.session_id,
      user_id: decoded.user_id,
      revoked: false,
      expires_at: { $gt: new Date() },
    }).lean();
    if (!session) throw new Error('Session invalide ou expirée');
    user_id = decoded.user_id;
  } else if (action === 'webauthn-login') {
    if (!email) throw new Error('email requis pour webauthn-login');
    const user = await User.findOne({ email_hash: hashForSearch(email) }).lean();
    if (!user) throw new Error('Utilisateur non trouvé');
    user_id = String(user._id);
  } else {
    throw new Error('Action invalide');
  }

  const bridge_id = uuidv4();
  const now = new Date();

  await MobileBridgeSession.create({
    bridge_id,
    action,
    user_id,
    mfa_token: action === 'mfa-verify' ? mfa_token : undefined,
    session_token: action === 'webauthn-register' ? session_token : undefined,
    code_challenge,
    code_challenge_method,
    origin,
    status: 'pending',
    created_at: now,
    expires_at: new Date(now.getTime() + BRIDGE_TTL_MS),
  });

  await logActivity({
    action: 'auth.mobile_bridge_init',
    actorId: user_id,
    actorType: 'user',
    severity: 'low',
    details: { bridge_action: action },
  });

  return { bridge_id };
}

// ─── Get Bridge Info (for browser page) ─────────────────────

export interface BridgeInfo {
  action: 'mfa-verify' | 'webauthn-register' | 'webauthn-login';
  user_id: string;
  status: string;
  webauthn_options?: any;
  challenge_id?: string;
}

/**
 * Browser page calls this to get bridge info and WebAuthn challenge.
 * Generates WebAuthn options on-the-fly based on the bridge action.
 */
export async function getBridgeInfo(bridgeId: string, origin: string): Promise<BridgeInfo> {
  const bridge = await MobileBridgeSession.findOne({
    bridge_id: bridgeId,
    status: 'pending',
    expires_at: { $gt: new Date() },
  }).lean();

  if (!bridge) throw new Error('Bridge expiré ou invalide');

  let webauthn_options: any;
  let challenge_id: string | undefined;

  if (bridge.action === 'mfa-verify') {
    const result = await generateWebAuthnAuthOpts(bridge.user_id, origin);
    webauthn_options = result.options;
    challenge_id = result.challenge_id;
  } else if (bridge.action === 'webauthn-register') {
    const result = await generateWebAuthnRegistrationOpts(bridge.user_id, origin);
    webauthn_options = result.options;
    challenge_id = result.challenge_id;
  } else if (bridge.action === 'webauthn-login') {
    const result = await generateWebAuthnAuthOpts(bridge.user_id, origin);
    webauthn_options = result.options;
    challenge_id = result.challenge_id;
  }

  return {
    action: bridge.action,
    user_id: bridge.user_id,
    status: bridge.status,
    webauthn_options,
    challenge_id,
  };
}

// ─── Complete Bridge (browser sends WebAuthn response) ──────

export interface CompleteBridgeParams {
  bridge_id: string;
  challenge_id: string;
  webauthn_response: any;
  device_name?: string;
  origin: string;
}

/**
 * Browser page calls this after successful WebAuthn ceremony.
 * Verifies the WebAuthn response using existing mfa.service functions.
 * Generates a one-time authorization code for the mobile app.
 */
export async function completeBridge(params: CompleteBridgeParams): Promise<{ authorization_code: string }> {
  const { bridge_id, challenge_id, webauthn_response, device_name, origin } = params;

  if (!webauthn_response) throw new Error('webauthn_response requis');

  // Atomically find and lock the bridge
  const bridge = await MobileBridgeSession.findOneAndUpdate(
    {
      bridge_id,
      status: 'pending',
      expires_at: { $gt: new Date() },
    },
    { status: 'completed' },
    { new: false }, // return the old doc to check status
  );

  if (!bridge) throw new Error('Bridge expiré, invalide ou déjà complété');

  try {
    // Verify WebAuthn response based on action
    if (bridge.action === 'mfa-verify') {
      const success = await verifyWebAuthnAuth(bridge.user_id, challenge_id, webauthn_response, origin);
      if (!success) throw new Error('Vérification WebAuthn échouée');
    } else if (bridge.action === 'webauthn-login') {
      const success = await verifyWebAuthnAuth(bridge.user_id, challenge_id, webauthn_response, origin);
      if (!success) throw new Error('Vérification WebAuthn échouée');
    } else if (bridge.action === 'webauthn-register') {
      await verifyWebAuthnRegistration(
        bridge.user_id,
        challenge_id,
        webauthn_response,
        device_name || 'Clé de sécurité',
        origin,
      );
    }

    // Generate one-time authorization code
    const authorization_code = crypto.randomBytes(32).toString('hex');
    const now = new Date();

    await MobileBridgeSession.updateOne(
      { bridge_id },
      {
        authorization_code,
        status: 'completed',
        code_expires_at: new Date(now.getTime() + CODE_TTL_MS),
      },
    );

    await logActivity({
      action: 'auth.mobile_bridge_complete',
      actorId: bridge.user_id,
      actorType: 'user',
      severity: 'low',
      details: { bridge_action: bridge.action },
    });

    return { authorization_code };
  } catch (err) {
    // Revert status on failure so user can retry
    await MobileBridgeSession.updateOne({ bridge_id }, { status: 'pending' });
    throw err;
  }
}

// ─── Exchange Code (mobile sends code + code_verifier) ──────

export interface ExchangeCodeParams {
  code: string;
  code_verifier: string;
  ip: string;
  userAgent: string;
}

/**
 * Mobile app exchanges the authorization code for a session token.
 * Validates PKCE: SHA256(code_verifier) must match code_challenge.
 * One-time use: atomically finds and deletes the bridge session.
 */
export async function exchangeCode(params: ExchangeCodeParams): Promise<{ token: string; user: any }> {
  const { code, code_verifier, ip, userAgent } = params;

  // Atomically find and mark as exchanged (one-time use)
  const bridge = await MobileBridgeSession.findOneAndUpdate(
    {
      authorization_code: code,
      status: 'completed',
      code_expires_at: { $gt: new Date() },
      expires_at: { $gt: new Date() },
    },
    { status: 'exchanged' },
    { new: false },
  );

  if (!bridge) throw new Error('Code invalide, expiré ou déjà utilisé');

  // PKCE verification: SHA256(code_verifier) must equal code_challenge
  const computedChallenge = crypto
    .createHash('sha256')
    .update(code_verifier)
    .digest('base64url');

  if (computedChallenge !== bridge.code_challenge) {
    // Revert — PKCE failed
    await MobileBridgeSession.updateOne({ bridge_id: bridge.bridge_id }, { status: 'completed' });
    throw new Error('PKCE verification failed');
  }

  // Delete the bridge session (fully consumed)
  await MobileBridgeSession.deleteOne({ bridge_id: bridge.bridge_id });

  // Create session based on action
  if (bridge.action === 'mfa-verify') {
    // Consume the MFA pending login token
    if (bridge.mfa_token) {
      await consumeMFAPendingLogin(bridge.mfa_token);
    }
    // Create full session (MFA verified)
    const result = await completeMFALogin(bridge.user_id, ip, userAgent);

    await logActivity({
      action: 'auth.mobile_bridge_exchange',
      actorId: bridge.user_id,
      actorType: 'user',
      severity: 'low',
      details: { bridge_action: 'mfa-verify' },
      ip,
    });

    return result;
  } else if (bridge.action === 'webauthn-login') {
    // Passkey login: WebAuthn already verified, create a full session
    const result = await completeMFALogin(bridge.user_id, ip, userAgent);

    await logActivity({
      action: 'auth.mobile_bridge_exchange',
      actorId: bridge.user_id,
      actorType: 'user',
      severity: 'low',
      details: { bridge_action: 'webauthn-login' },
      ip,
    });

    return result;
  } else {
    // webauthn-register: user already has a session, return user info
    const user = await User.findById(bridge.user_id).select('-password').lean();
    if (!user) throw new Error('Utilisateur non trouvé');

    // Return existing session info (the user is already authenticated)
    // The mobile already has a token; we return updated user info (e.g., mfa_enabled may have changed)
    await logActivity({
      action: 'auth.mobile_bridge_exchange',
      actorId: bridge.user_id,
      actorType: 'user',
      severity: 'low',
      details: { bridge_action: 'webauthn-register' },
      ip,
    });

    return {
      token: bridge.session_token!,
      user: { _id: String(user._id), name: user.name, email: user.email, role: user.role },
    };
  }
}

// ─── Bridge Status (polling fallback) ───────────────────────

export interface BridgeStatus {
  status: 'pending' | 'completed' | 'expired';
  authorization_code?: string;
}

/**
 * Mobile polls this if deep link doesn't fire (some Android browsers).
 * Returns the authorization code when the bridge is completed.
 */
export async function getBridgeStatus(bridgeId: string): Promise<BridgeStatus> {
  const bridge = await MobileBridgeSession.findOne({ bridge_id: bridgeId }).lean();

  if (!bridge) return { status: 'expired' };
  if (bridge.expires_at < new Date()) return { status: 'expired' };

  if (bridge.status === 'completed' && bridge.authorization_code) {
    return {
      status: 'completed',
      authorization_code: bridge.authorization_code,
    };
  }

  return { status: 'pending' };
}
