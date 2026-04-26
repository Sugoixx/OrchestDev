/**
 * Auth Middleware — Notaly
 *
 * Session-based JWT verification with dual token support (cookie + Bearer).
 * Backward compatible: keeps authMiddleware, AuthRequest, signToken exports.
 */

import { Request, Response, NextFunction } from 'express';
import { verifyJwt, signJwt, type DecodedJwt } from '../config/jwt.js';
import { findValidSession } from '../modules/auth/auth.service.js';
import { MFA_SETUP_ALLOWED_PATHS } from '../config/accessPolicies.js';
import User from '../models/User.js';

export interface AuthRequest extends Request {
  userId?: string;
  currentUser?: {
    user_id: string;
    email: string;
    role: string;
    session_id: string;
    language: string;
  };
}

const COOKIE_NAME = 'session_token';

// Throttle lastActivityAt updates — max once per hour per user (in-memory)
const activityUpdateCache = new Map<string, number>();
const ACTIVITY_THROTTLE_MS = 60 * 60 * 1000; // 1 hour

function updateLastActivity(userId: string): void {
  const now = Date.now();
  const last = activityUpdateCache.get(userId);
  if (last && now - last < ACTIVITY_THROTTLE_MS) return;
  activityUpdateCache.set(userId, now);
  // Fire-and-forget — non-blocking
  User.updateOne({ _id: userId }, { $set: { lastActivityAt: new Date(now) } }).exec().catch(() => {});
}

/**
 * Main auth middleware — extracts JWT from cookie or Bearer header,
 * verifies signature, checks session in DB.
 */
export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  // 1. Extract token: cookie first, then Authorization header
  let token: string | undefined;

  if (req.cookies?.[COOKIE_NAME]) {
    token = req.cookies[COOKIE_NAME];
  } else {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      token = header.slice(7);
    }
  }

  if (!token) {
    res.status(401).json({ message: 'Token manquant' });
    return;
  }

  // 2. Verify JWT
  let decoded: DecodedJwt;
  try {
    decoded = verifyJwt(token);
  } catch {
    res.status(401).json({ message: 'Token invalide' });
    return;
  }

  // 3. Check session in DB
  findValidSession(decoded.session_id)
    .then(async (session) => {
      if (!session) {
        res.status(401).json({ message: 'Session expirée ou révoquée' });
        return;
      }

      // 3b. Check user status (reject deleted/pending_deletion)
      const userDoc = await User.findById(decoded.user_id).select('status language').lean();
      if (!userDoc || userDoc.status === 'deleted' || userDoc.status === 'pending_deletion') {
        res.status(403).json({ message: 'Compte supprimé ou en cours de suppression' });
        return;
      }

      // 4. Attach user info (backward compat + new fields)
      req.userId = decoded.user_id;
      req.currentUser = {
        user_id: decoded.user_id,
        email: decoded.email,
        role: decoded.role,
        session_id: decoded.session_id,
        language: (userDoc as any)?.language || 'fr',
      };

      // 5. Track last activity (throttled — max once per hour)
      updateLastActivity(decoded.user_id);

      next();
    })
    .catch(() => {
      res.status(500).json({ message: 'Erreur serveur' });
    });
}

/**
 * MFA Setup guard — blocks all routes except MFA setup endpoints
 * when session has mfa_setup_required flag.
 */
export function verifyMFASetup(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.status(401).json({ message: 'Non authentifié' });
    return;
  }

  // Check if session has mfa_setup_required by looking up session
  findValidSession(req.currentUser.session_id)
    .then((session) => {
      if (session?.mfa_setup_required) {
        // Check if the current path is in the allowed list
        const requestPath = `/auth${req.path}`;
        const isAllowed = MFA_SETUP_ALLOWED_PATHS.some(
          (p) => requestPath.startsWith(p),
        );

        if (!isAllowed) {
          res.status(403).json({
            message: 'Configuration MFA requise',
            mfa_setup_required: true,
          });
          return;
        }
      }

      next();
    })
    .catch(() => {
      res.status(500).json({ message: 'Erreur serveur' });
    });
}

/**
 * Legacy signToken — backward compatibility alias.
 * @deprecated Use signJwt from config/jwt.ts instead.
 */
export function signToken(userId: string): string {
  return signJwt({
    user_id: userId,
    email: '',
    role: 'user',
    session_id: 'legacy',
  });
}
