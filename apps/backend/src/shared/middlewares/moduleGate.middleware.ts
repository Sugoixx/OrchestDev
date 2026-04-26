/**
 * Module Gate Middleware
 *
 * Express middleware that checks if a specific module is active for the current tenant.
 * Returns 403 if the module is disabled/unavailable.
 * No-op if SAAS_MODE is false (standalone mode = all modules active).
 */

import { Request, Response, NextFunction } from 'express';
import { env } from '../../config';
import { isModuleActiveForTenant } from '../services/moduleRegistry.service';
import type { Tenant } from '../../modules/saas/saas.types';

/**
 * Creates a middleware that gates access to a specific module.
 *
 * Usage in routes:
 *   router.use('/photos', requireModule('photos'), photosRoutes);
 */
export function requireModule(moduleId: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // Standalone mode (non-SaaS) → all modules always active
    if (!env.SAAS_MODE) {
      next();
      return;
    }

    const tenant = (req as any).tenant as Tenant | undefined;

    // No tenant context (SaaS admin routes, health check, etc.) → allow
    if (!tenant) {
      next();
      return;
    }

    const active = await isModuleActiveForTenant(tenant, moduleId);
    if (!active) {
      res.status(403).json({
        error: 'module_disabled',
        module: moduleId,
        message: `Le module "${moduleId}" n'est pas activé pour votre établissement. Contactez votre administrateur ou activez-le depuis Paramètres > Modules.`,
      });
      return;
    }

    next();
  };
}
