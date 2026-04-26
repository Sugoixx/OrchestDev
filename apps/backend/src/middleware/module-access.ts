import type { NextFunction, Response } from 'express';
import type { AuthRequest } from './auth.js';
import { getModuleAccess, type AppModuleKey } from '../services/module-access.service.js';

const MESSAGE_BY_REASON: Record<string, string> = {
  global_disabled: 'Module desactive par l administrateur',
  user_disabled: 'Module desactive dans vos parametres',
  plan_too_low: 'Plan insuffisant pour acceder a ce module',
};

const CODE_BY_REASON: Record<string, string> = {
  global_disabled: 'MODULE_DISABLED_BY_ADMIN',
  user_disabled: 'MODULE_DISABLED_BY_USER',
  plan_too_low: 'PLAN_TOO_LOW',
};

export function requireModuleAccess(module: AppModuleKey) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) {
        res.status(401).json({ message: 'Non authentifie' });
        return;
      }

      const access = await getModuleAccess(req.userId, module);
      if (access.allowed) {
        next();
        return;
      }

      const reason = access.reason || 'global_disabled';
      res.status(403).json({
        message: MESSAGE_BY_REASON[reason] || 'Module indisponible',
        code: CODE_BY_REASON[reason] || 'MODULE_UNAVAILABLE',
        module,
        plan: access.plan,
        minPlan: access.minPlan,
      });
    } catch (err) {
      console.error(`[module-access:${module}]`, err);
      res.status(500).json({ message: 'Erreur serveur' });
    }
  };
}
