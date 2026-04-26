/**
 * Plan Guard Middleware — Notaly
 *
 * Checks that the user's subscription allows the requested feature.
 * AI quota now uses credit-based system + BYOK bypass.
 * Usage: router.post('/deploy', requirePlan('ai_deploy'), handler)
 */
import { Response, NextFunction } from 'express';
import type { AuthRequest } from './auth.js';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import { getPlanLimits } from '../config/plans.js';
import { canAfford, applyMonthlyGrant } from '../modules/credits/credits.service.js';

/**
 * Require that the user's plan includes a specific feature.
 * AI features (ai_deploy, ai_coach) are also allowed if user has credits or BYOK,
 * regardless of plan — pay-as-you-go model.
 */
export function requirePlan(feature: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) {
        res.status(401).json({ message: 'Non authentifié' });
        return;
      }

      const sub = await (Subscription as any).getOrCreate(req.userId);
      const limits = await getPlanLimits(sub.plan);

      // AI features: allow if plan includes it OR user has credits/BYOK
      const AI_FEATURES = ['ai_deploy', 'ai_coach'];
      if (!limits.features.includes(feature)) {
        if (AI_FEATURES.includes(feature)) {
          // Check if user has credits or is BYOK — they can pay-as-you-go
          const model = req.body?.model || 'gpt-5.4-nano';
          const mode = req.body?.mode || 'realtime';
          const check = await canAfford(req.userId.toString(), model, mode);
          if (!check.allowed) {
            res.status(403).json({
              message: 'Crédits IA insuffisants pour cette fonctionnalité',
              currentPlan: sub.plan,
              requiredFeature: feature,
              balance: check.balance,
              upgrade: true,
              buyCredits: true,
            });
            return;
          }
          // User can afford — let through
        } else {
          res.status(403).json({
            message: 'Fonctionnalité non disponible avec votre plan',
            currentPlan: sub.plan,
            requiredFeature: feature,
            upgrade: true,
          });
          return;
        }
      }

      // Attach subscription to request for downstream use
      (req as any).subscription = sub;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Require that the user can use AI (has credits or is BYOK).
 * Credit-based system: checks balance against estimated cost.
 * BYOK users bypass credit checks entirely.
 * Also triggers monthly credit grant if applicable.
 */
export function requireAIQuota() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) {
        res.status(401).json({ message: 'Non authentifié' });
        return;
      }

      const sub = await (Subscription as any).getOrCreate(req.userId);

      // Apply monthly grant if eligible (non-blocking check)
      await applyMonthlyGrant(req.userId.toString(), sub.plan).catch(() => {});

      // Determine model/mode from request body for cost estimation
      const model = req.body?.model || 'gpt-5.4-nano';
      const mode = req.body?.mode || 'realtime';

      const check = await canAfford(req.userId.toString(), model, mode);

      if (!check.allowed) {
        res.status(429).json({
          message: 'Crédits IA insuffisants',
          currentPlan: sub.plan,
          balance: check.balance,
          estimated: check.estimated,
          isBYOK: check.isBYOK,
          upgrade: true,
          buyCredits: true,
        });
        return;
      }

      (req as any).subscription = sub;
      (req as any).isBYOK = check.isBYOK;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Require that the user has given global AI consent (RGPD).
 */
export function requireAIConsent() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) {
        res.status(401).json({ message: 'Non authentifié' });
        return;
      }
      const user = await User.findById(req.userId).select('aiConsented').lean();
      if (!user || user.aiConsented !== true) {
        res.status(403).json({ message: 'Consentement IA requis', code: 'AI_CONSENT_REQUIRED' });
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Check max habits limit before creating a new habit.
 */
export function requireHabitQuota() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) {
        res.status(401).json({ message: 'Non authentifié' });
        return;
      }

      const sub = await (Subscription as any).getOrCreate(req.userId);
      const limits = await getPlanLimits(sub.plan);

      if (limits.maxHabits !== Infinity) {
        const Habit = (await import('../models/Habit.js')).default;
        const count = await Habit.countDocuments({ userId: req.userId });
        if (count >= limits.maxHabits) {
          res.status(403).json({
            message: `Limite de ${limits.maxHabits} habitudes atteinte`,
            currentPlan: sub.plan,
            maxHabits: limits.maxHabits,
            upgrade: true,
          });
          return;
        }
      }

      (req as any).subscription = sub;
      next();
    } catch (err) {
      next(err);
    }
  };
}
