/**
 * JWT Configuration — Notaly
 *
 * HS256 with issuer/audience validation.
 * Payload: { user_id, email, role, session_id }
 * CRITICAL: Never put passwords, secrets, or PII in JWT payload.
 */

import * as jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'notaly-dev-secret-change-in-production-min32chars';
const JWT_EXPIRATION_DAYS = parseInt(process.env.JWT_EXPIRATION_DAYS || '7', 10);
const ISSUER = 'notaly';
const AUDIENCE = 'notaly-app';

export interface JwtPayload {
  user_id: string;
  email: string;
  role: string;
  session_id: string;
}

export interface DecodedJwt extends JwtPayload {
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

/**
 * Sign a JWT with standard claims.
 */
export function signJwt(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: `${JWT_EXPIRATION_DAYS}d`,
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}

/**
 * Verify and decode a JWT. Throws on invalid/expired tokens.
 */
export function verifyJwt(token: string): DecodedJwt {
  return jwt.verify(token, JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: ISSUER,
    audience: AUDIENCE,
  }) as DecodedJwt;
}

/**
 * Get JWT expiration in milliseconds (for cookie maxAge).
 */
export function getJwtExpirationMs(): number {
  return JWT_EXPIRATION_DAYS * 24 * 60 * 60 * 1000;
}
