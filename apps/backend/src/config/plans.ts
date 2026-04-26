/**
 * Plan Configuration — Notaly
 *
 * Defines plan limits and RevenueCat entitlement mapping.
 * These are the DEFAULT values; overridden by AppConfig in DB when available.
 */
import AppConfig from '../models/AppConfig';

export const PLAN_TYPES = ['free', 'starter', 'pro', 'lifetime'] as const;
export type Plan = (typeof PLAN_TYPES)[number];

export interface PlanLimits {
  maxHabits: number;
  aiRequestsPerMonth: number;
  creditsPerMonth: number;
  features: string[];
}

export const DEFAULT_PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: {
    maxHabits: 5,
    aiRequestsPerMonth: 0,
    creditsPerMonth: 0,
    features: ['habits_basic', 'ideas_unlimited', 'ai_credits', 'ai_deploy', 'ai_coach'],
  },
  starter: {
    maxHabits: Infinity,
    aiRequestsPerMonth: 0,
    creditsPerMonth: 100,
    features: ['habits_unlimited', 'ideas_unlimited', 'ai_deploy', 'ai_coach', 'ai_credits', 'analytics_advanced'],
  },
  pro: {
    maxHabits: Infinity,
    aiRequestsPerMonth: 0,
    creditsPerMonth: 400,
    features: ['habits_unlimited', 'ideas_unlimited', 'ai_deploy', 'ai_coach', 'analytics_advanced', 'model_choice', 'ai_credits'],
  },
  lifetime: {
    maxHabits: Infinity,
    aiRequestsPerMonth: Infinity,
    creditsPerMonth: 0,
    features: ['habits_unlimited', 'ideas_unlimited', 'ai_deploy', 'ai_coach', 'analytics_advanced', 'byok', 'model_choice', 'ai_credits'],
  },
};

/**
 * RevenueCat entitlement → Plan mapping
 */
export const REVENUECAT_ENTITLEMENT_TO_PLAN: Record<string, Plan> = {
  starter: 'starter',
  pro: 'pro',
  lifetime: 'lifetime',
};

/**
 * RevenueCat product identifiers
 */
export const REVENUECAT_PRODUCT_IDS = {
  starter_monthly: 'notaly_starter_monthly',
  starter_yearly: 'notaly_starter_yearly',
  pro_monthly: 'notaly_pro_monthly',
  pro_yearly: 'notaly_pro_yearly',
  lifetime: 'notaly_lifetime',
};

// ─── AppConfig cache ────────────────────────────────────────
let _cachedLimits: Record<Plan, PlanLimits> | null = null;
let _cacheTTL = 0;
const CACHE_DURATION_MS = 60_000; // 1 minute

async function loadLimitsFromDB(): Promise<Record<Plan, PlanLimits>> {
  try {
    const config = await AppConfig.getConfig();
    if (config?.plans) {
      const result = {} as Record<Plan, PlanLimits>;
      for (const p of PLAN_TYPES) {
        const db = config.plans[p];
        const dbMax = db.maxHabits;
        const dbAI = db.aiRequestsPerMonth;
        result[p] = {
          maxHabits: (dbMax == null || dbMax <= -1) ? Infinity : dbMax,
          aiRequestsPerMonth: (dbAI == null || dbAI <= -1) ? Infinity : dbAI,
          creditsPerMonth: db.creditsPerMonth ?? DEFAULT_PLAN_LIMITS[p].creditsPerMonth,
          features: db.features,
        };
      }
      return result;
    }
  } catch {
    // DB not available yet — fall back to defaults
  }
  return DEFAULT_PLAN_LIMITS;
}

/**
 * Get plan limits. Reads from AppConfig DB with 1-minute cache, falls back to defaults.
 */
export async function getPlanLimits(plan: Plan): Promise<PlanLimits> {
  const now = Date.now();
  if (!_cachedLimits || now > _cacheTTL) {
    _cachedLimits = await loadLimitsFromDB();
    _cacheTTL = now + CACHE_DURATION_MS;
  }
  return _cachedLimits[plan] || DEFAULT_PLAN_LIMITS.free;
}

/**
 * Synchronous version using cached values only (for middleware hot path).
 * Returns defaults if cache is cold.
 */
export function getPlanLimitsSync(plan: Plan): PlanLimits {
  if (_cachedLimits) return _cachedLimits[plan] || DEFAULT_PLAN_LIMITS.free;
  return DEFAULT_PLAN_LIMITS[plan] || DEFAULT_PLAN_LIMITS.free;
}

/** Invalidate the cache (call after admin updates plans). */
export function invalidatePlanCache(): void {
  _cachedLimits = null;
  _cacheTTL = 0;
}

/**
 * Check if a plan string is valid.
 */
export function isValidPlan(value: string): value is Plan {
  return PLAN_TYPES.includes(value as Plan);
}
