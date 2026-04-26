/**
 * Rate Limiting Middleware
 *
 * Protects against brute-force attacks, credential stuffing, and API abuse
 */

import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../../config/env';

/**
 * Strict rate limiter for authentication endpoints
 * Prevents brute-force login attempts
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // 15 failed attempts per window
  message: {
    detail: 'Too many login attempts. Please try again after 15 minutes.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  skipSuccessfulRequests: true, // Ne compter que les échecs (pas les logins réussis)
  skipFailedRequests: false, // Count failed requests
  // Use client IP for rate limiting (works with trust proxy setting)
  keyGenerator: (req) => {
    return ipKeyGenerator(req.ip || 'unknown');
  },
  handler: (req, res) => {
    // Déclencher reCAPTCHA au lieu de bloquer directement
    res.status(428).json({
      captcha_required: true,
      risk_level: 'high',
      message: 'Too many login attempts. Please try again after 15 minutes.',
      retryAfter: '15 minutes'
    });
  }
});

/**
 * Standard API rate limiter
 * General protection for all API endpoints
 */
export const apiRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: env.NODE_ENV === 'production' ? 100 : 1000, // 100 requests per minute in production
  message: {
    detail: 'Too many requests. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  keyGenerator: (req) => {
    return ipKeyGenerator(req.ip || 'unknown');
  }
});

/**
 * Rate limiter for admin registration endpoint
 * More generous than auth limiter since admin creates users in batch
 */
export const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 creations per window
  message: {
    detail: 'Too many registration attempts. Please try again after 15 minutes.',
    retryAfter: '15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Only count failed attempts
  keyGenerator: (req) => {
    return ipKeyGenerator(req.ip || 'unknown');
  }
});

/**
 * Strict rate limiter for sensitive operations
 * Used for password reset, email change, etc.
 */
export const sensitiveOperationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 attempts per hour
  message: {
    detail: 'Too many attempts. Please try again after 1 hour.',
    retryAfter: '1 hour'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Only count failed attempts
  keyGenerator: (req) => {
    return ipKeyGenerator(req.ip || 'unknown');
  }
});
