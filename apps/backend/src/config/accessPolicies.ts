/**
 * Access Policies — Notaly
 *
 * Roles, auth levels, and route permissions.
 */

export const ALL_ROLES = ['user', 'admin', 'coach'] as const;
export type Role = (typeof ALL_ROLES)[number];

export const ADMIN_ROLES: readonly Role[] = ['admin'] as const;
export const COACH_ROLES: readonly Role[] = ['coach'] as const;

/**
 * Auth level required per role.
 * - mfa_required: Must complete MFA setup + verify on each login
 * - password_only: Standard password auth, MFA optional
 */
export type AuthLevel = 'mfa_required' | 'password_only';

export const AUTH_LEVEL_BY_ROLE: Record<Role, AuthLevel> = {
  admin: 'mfa_required',
  coach: 'password_only',
  user: 'password_only',
};

/**
 * Routes accessible by role (for frontend route guards).
 */
export const ROUTE_ROLES: Record<string, readonly Role[]> = {
  '/dashboard': ALL_ROLES,
  '/ideas': ALL_ROLES,
  '/habits': ALL_ROLES,
  '/planner': ALL_ROLES,
  '/admin': ADMIN_ROLES,
  '/admin/users': ADMIN_ROLES,
  '/admin/activity-logs': ADMIN_ROLES,
  '/admin/rgpd': ADMIN_ROLES,
  '/coach': COACH_ROLES,
};

/**
 * MFA setup endpoints — allowed even when mfa_setup_required is true.
 */
export const MFA_SETUP_ALLOWED_PATHS = [
  '/auth/mfa/status',
  '/auth/mfa/totp/setup',
  '/auth/mfa/totp/verify',
  '/auth/mfa/webauthn/register-options',
  '/auth/mfa/webauthn/register',
  '/auth/logout',
  '/auth/me',
];
