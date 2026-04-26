/**
 * Feature Flag Middleware — Notaly
 *
 * requireFeature(key) checks:
 * 1. Flag exists and is enabled
 * 2. User's plan is in targetPlans (or targetPlans is empty = all plans)
 * 3. User passes rollout percentage (deterministic hash of userId)
 *
 * Uses an in-memory cache refreshed every 60s.
 */

import type { Response, NextFunction } from 'express';
import AppConfig, { type IFeatureFlag, type PlanKey } from '../models/AppConfig.js';
import crypto from 'crypto';
import type { AuthRequest } from './auth.js';
import Subscription from '../models/Subscription.js';

/* ── Cache ── */

let flagCache: IFeatureFlag[] = [];
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60_000; // 1 minute

async function getFlags(): Promise<IFeatureFlag[]> {
  const now = Date.now();
  if (now - cacheTimestamp < CACHE_TTL_MS && flagCache.length > 0) {
    return flagCache;
  }
  const config = await AppConfig.getConfig();
  flagCache = config.featureFlags ?? [];
  cacheTimestamp = now;
  return flagCache;
}

/** Call after admin changes to feature flags */
export function invalidateFeatureFlagCache(): void {
  cacheTimestamp = 0;
}

/* ── Rollout Hash ── */

/**
 * Deterministic 0-99 bucket from userId + flagKey.
 * Same user always lands in the same bucket for a given flag.
 */
function rolloutBucket(userId: string, flagKey: string): number {
  const hash = crypto.createHash('sha256').update(`${userId}:${flagKey}`).digest();
  return hash.readUInt16BE(0) % 100;
}

/* ── Check Function ── */

export async function isFeatureEnabled(
  flagKey: string,
  userId?: string,
  userPlan?: PlanKey,
): Promise<boolean> {
  const flags = await getFlags();
  const flag = flags.find((f) => f.key === flagKey);

  // Flag doesn't exist → not enabled
  if (!flag) return false;

  // Flag disabled globally
  if (!flag.enabled) return false;

  // Plan check: if targetPlans is non-empty, user must be on one of those plans
  if (flag.targetPlans.length > 0) {
    if (!userPlan || !flag.targetPlans.includes(userPlan)) return false;
  }

  // Rollout percentage: 100 = everyone, < 100 = deterministic bucket
  if (flag.rolloutPercentage < 100 && userId) {
    if (rolloutBucket(userId, flagKey) >= flag.rolloutPercentage) return false;
  }

  return true;
}

/* ── Middleware Factory ── */

/**
 * Express middleware that blocks the request if the feature flag is not enabled.
 *
 * Usage: router.post('/voice/transcribe', requireAuth, requireFeature('voice_input'), handler)
 */
export function requireFeature(flagKey: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.userId) {
      res.status(401).json({ error: 'Non authentifié' });
      return;
    }

    const subscription = (req as any).subscription ?? await (Subscription as any).getOrCreate(req.userId);
    const userPlan = subscription?.plan as PlanKey | undefined;

    const enabled = await isFeatureEnabled(flagKey, req.userId, userPlan);
    if (!enabled) {
      res.status(403).json({ error: `Fonctionnalité "${flagKey}" non disponible` });
      return;
    }

    (req as any).subscription = subscription;
    next();
  };
}
