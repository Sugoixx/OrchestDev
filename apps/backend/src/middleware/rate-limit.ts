/**
 * Rate Limiting Middleware — Notaly
 *
 * Shared express-rate-limit presets with consistent JSON 429 responses.
 */

import type { Request } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

function getUserOrIpKey(req: Request) {
  const userId = (req as Request & { userId?: string }).userId;
  return userId ? `user:${userId}` : `ip:${ipKeyGenerator(req.ip ?? '')}`;
}

/**
 * Auth rate limiter — login, MFA verify.
 * 15 requests per 15 minutes, only counts failed requests.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Trop de tentatives. Réessayez dans quelques minutes.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});

/**
 * Register rate limiter.
 * 20 requests per 15 minutes.
 */
export const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Trop d\'inscriptions. Réessayez plus tard.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});

/**
 * Sensitive operations — password reset, email change.
 * 3 requests per hour.
 */
export const sensitiveOperationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Opération limitée. Réessayez dans une heure.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});

/**
 * Extract a stable key from the request for rate-limiting purposes.
 * Reads the JWT sub claim without full verification (auth is done separately).
 * Falls back to IP so unauthenticated requests are still limited.
 */
function getApiRateLimitKey(req: Request): string {
  try {
    const token =
      (req.cookies as Record<string, string> | undefined)?.token ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : undefined);
    if (token) {
      // Decode payload without verification — only used for bucketing, not auth
      const payload = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
      ) as { sub?: string; id?: string };
      const userId = payload.sub ?? payload.id;
      if (userId) return `user:${userId}`;
    }
  } catch {
    // ignore — fall through to IP
  }
  return `ip:${ipKeyGenerator(req.ip ?? '')}`;
}

/**
 * General API rate limiter — applied globally in production.
 * 100 requests per minute per authenticated user (IP fallback for unauthenticated).
 */
export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getApiRateLimitKey,
  skip: () => process.env.NODE_ENV !== 'production',
  message: { success: false, message: 'Trop de requêtes. Réessayez dans un instant.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});

/**
 * AI endpoint rate limiter — expensive operations (API costs).
 * 20 requests per minute per IP.
 */
export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Trop de requêtes IA. Réessayez dans un instant.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});

/**
 * Messenger user search limiter.
 * 20 requests per minute per IP.
 */
export const messengerSearchRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
  message: { success: false, message: 'Trop de recherches Messenger. Réessayez dans une minute.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});

/**
 * Messenger send-message limiter.
 * 12 requests per minute per authenticated user, with IP fallback.
 */
export const messengerSendMessageRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserOrIpKey,
  message: { success: false, message: 'Trop de messages envoyés. Réessayez dans une minute.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});

/**
 * Messenger room creation limiter.
 * 10 requests per 10 minutes per authenticated user, with IP fallback.
 */
export const messengerRoomCreationRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserOrIpKey,
  message: { success: false, message: 'Trop de créations de conversation. Réessayez dans quelques minutes.' },
  handler: (_req, res, _next, options) => {
    res.status(429).json(options.message);
  },
});
