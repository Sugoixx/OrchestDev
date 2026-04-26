import { Request, Response, NextFunction } from "express";
import { getDb } from "../../config/mongo";
import { verifyJwt } from "../../config/jwt";
import { User, UserSession } from "../../types/common";
import { verifyDeviceToken } from "../../modules/auth/device-fingerprint.service";

// Type for authenticated user (without password)
export type AuthenticatedUser = Omit<User, 'password'> & {
  mfa_setup_required?: boolean;
};

export interface AuthRequest extends Request {
  currentUser?: AuthenticatedUser;
}

// Extend Express Request type globally
declare global {
  namespace Express {
    interface Request {
      currentUser?: AuthenticatedUser;
    }
  }
}

/**
 * Routes allowed during limited MFA setup session.
 * Only MFA configuration + basic auth routes are accessible.
 * Uses req.originalUrl (full path including /api/auth/ prefix).
 */
const MFA_SETUP_ALLOWED_PATHS = [
  '/api/auth/mfa/',      // All MFA management routes (setup, verify, register, status, credentials)
  '/api/auth/me',        // Get current user
  '/api/auth/logout',    // Allow logout
];

/**
 * Routes exemptées de la vérification device (toujours accessibles).
 * Permet au frontend de se déconnecter proprement même si l'appareil est révoqué.
 * Note: /api/auth/me n'est PAS exempté — le 401 device_revoked est géré par
 * AuthContext (setUser=null + deviceRevoked=true) sans hard redirect.
 */
const DEVICE_CHECK_EXEMPT_PATHS = [
  '/api/auth/logout',
];

function isPathAllowedForMfaSetup(originalUrl: string): boolean {
  // Strip query string if any
  const path = originalUrl.split('?')[0];
  return MFA_SETUP_ALLOWED_PATHS.some(allowed => path.startsWith(allowed));
}

function isDeviceCheckExempt(originalUrl: string): boolean {
  const path = originalUrl.split('?')[0];
  return DEVICE_CHECK_EXEMPT_PATHS.some(allowed => path.startsWith(allowed));
}

/**
 * Vérifie que l'appareil existe toujours dans user_devices.
 * Si le cookie device_token est présent mais l'appareil a été supprimé → 401.
 * Si pas de cookie device_token → on laisse passer (ancien client, pas encore de cookie).
 * Retourne true si OK, false si l'appareil a été révoqué.
 */
async function verifyDeviceExists(
  req: AuthRequest,
  res: Response,
  userId: string
): Promise<boolean> {
  // Routes exemptées (logout, me)
  if (isDeviceCheckExempt(req.originalUrl)) return true;

  const deviceTokenCookie = req.cookies?.device_token;
  if (!deviceTokenCookie) {
    // Pas de cookie GAIA → ancien client ou premier login, on laisse passer
    return true;
  }

  const verified = verifyDeviceToken(deviceTokenCookie);
  if (!verified) {
    // Cookie invalide/corrompu → forcer re-login
    res.clearCookie('session_token', { path: '/' });
    res.clearCookie('device_token', { path: '/' });
    res.status(401).json({
      detail: 'Appareil non reconnu. Veuillez vous reconnecter.',
      device_revoked: true,
    });
    return false;
  }

  // Vérifier que le userId du cookie correspond
  if (verified.userId !== userId) {
    res.clearCookie('session_token', { path: '/' });
    res.clearCookie('device_token', { path: '/' });
    res.status(401).json({
      detail: 'Session invalide. Veuillez vous reconnecter.',
      device_revoked: true,
    });
    return false;
  }

  // Vérifier que l'appareil existe toujours en BDD
  const db = getDb();
  const device = await db.collection('user_devices').findOne({
    user_id: userId,
    device_id: verified.deviceId,
  });

  if (!device) {
    // Appareil supprimé de la BDD → révoquer la session
    console.warn(`[Auth] Device ${verified.deviceId} no longer exists for user ${userId} — revoking session`);

    // Supprimer aussi la session en BDD
    await db.collection('user_sessions').deleteMany({ user_id: userId }).catch(() => {});

    res.clearCookie('session_token', { path: '/' });
    res.clearCookie('device_token', { path: '/' });
    res.status(401).json({
      detail: 'Cet appareil a été révoqué. Veuillez vous reconnecter.',
      device_revoked: true,
    });
    return false;
  }

  return true;
}

async function authMiddlewareAsync(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    // Database connection is established at server startup (src/index.ts)
    // No need to reconnect on every request - MongoDB driver handles connection pooling
    const db = getDb();

    let token: string | undefined;
    if (req.cookies?.session_token) {
      token = req.cookies.session_token;
    } else if (req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({ detail: "Not authenticated" });
    }

    // Try JWT first
    const payload = verifyJwt(token);
    if (payload?.user_id) {
      // Verify session still exists (allows session revocation on device removal)
      const session = await db
        .collection<UserSession>("user_sessions")
        .findOne({ session_token: token });

      if (!session || new Date(session.expires_at) < new Date()) {
        res.clearCookie('session_token', { path: '/' });
        return res.status(401).json({ detail: "Session revoked" });
      }

      const user = await db
        .collection<User>("users")
        .findOne(
          { user_id: payload.user_id },
          { projection: { _id: 0, password: 0 } }
        );

      if (!user) {
        return res.status(401).json({ detail: "Invalid token" });
      }

      // Type assertion: we know password is excluded by projection
      req.currentUser = user as AuthenticatedUser;

      // ─── MFA SETUP GUARD ──────────────────────────────────
      // If session has mfa_setup_required flag, restrict to MFA setup routes only.
      // This prevents users from accessing the app without configuring MFA first.
      // En production : obligatoire pour tous les rôles
      // En mode démo standalone : obligatoire seulement pour admin (pour tester)
      // En tenant SaaS "demo" : jamais obligatoire (démo commerciale)
      const isAdmin = req.currentUser.role === 'admin';
      const isTenantDemo = (req as any).tenantSlug === 'demo';
      if (!isTenantDemo && (session as any).mfa_setup_required === true) {
        req.currentUser.mfa_setup_required = true;
        if (!isPathAllowedForMfaSetup(req.originalUrl)) {
          return res.status(403).json({
            detail: 'Configuration MFA obligatoire avant d\'accéder à l\'application',
            mfa_setup_required: true,
          });
        }
      }

      // ─── DEVICE EXISTENCE CHECK ───────────────────────────
      // Vérifie que l'appareil (cookie device_token) existe toujours en BDD.
      // Si supprimé → 401 + clear cookies → force re-login.
      const deviceOk = await verifyDeviceExists(req, res, payload.user_id);
      if (!deviceOk) return;

      return next();
    }

    // Try session token
    const session = await db
      .collection<UserSession>("user_sessions")
      .findOne({ session_token: token });

    if (!session) {
      return res.status(401).json({ detail: "Invalid session" });
    }

    const expires = new Date(session.expires_at);
    if (expires < new Date()) {
      return res.status(401).json({ detail: "Session expired" });
    }

    const user = await db
      .collection<User>("users")
      .findOne(
        { user_id: session.user_id },
        { projection: { _id: 0, password: 0 } }
      );

    if (!user) {
      return res.status(401).json({ detail: "User not found" });
    }

    // Type assertion: we know password is excluded by projection
    req.currentUser = user as AuthenticatedUser;

    // ─── MFA SETUP GUARD (session token path) ───────────────
    // En production : obligatoire pour tous | En démo standalone : seulement admin
    // En tenant SaaS "demo" : jamais obligatoire
    const isAdminSession = req.currentUser.role === 'admin';
    const isTenantDemoSession = (req as any).tenantSlug === 'demo';
    if (!isTenantDemoSession && (session as any).mfa_setup_required === true) {
      req.currentUser.mfa_setup_required = true;
      if (!isPathAllowedForMfaSetup(req.originalUrl)) {
        return res.status(403).json({
          detail: 'Configuration MFA obligatoire avant d\'accéder à l\'application',
          mfa_setup_required: true,
        });
      }
    }

    // ─── DEVICE EXISTENCE CHECK (session token path) ────────
    const deviceOk2 = await verifyDeviceExists(req, res, session.user_id);
    if (!deviceOk2) return;

    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    res.status(500).json({ detail: "Auth error" });
  }
}

// Wrapper pour Express qui gère les async middlewares
export function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  // Appeler la fonction async et capturer les erreurs
  Promise.resolve(authMiddlewareAsync(req, res, next)).catch(next);
}

