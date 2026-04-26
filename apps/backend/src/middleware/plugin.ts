/**
 * Plugin Middleware — Notaly
 *
 * requirePlugin(pluginId) — checks plugin enabled + user plan eligibility.
 */

import type { Response, NextFunction } from 'express';
import type { AuthRequest } from './auth.js';
import AppConfig, { type IPlugin } from '../models/AppConfig.js';

let pluginCache: IPlugin[] | null = null;
let pluginCacheAt = 0;
const CACHE_TTL = 60_000; // 1 minute

async function getPlugins(): Promise<IPlugin[]> {
  if (pluginCache && Date.now() - pluginCacheAt < CACHE_TTL) return pluginCache;
  const config = await (AppConfig as any).getConfig();
  pluginCache = config.plugins || [];
  pluginCacheAt = Date.now();
  return pluginCache!;
}

export function invalidatePluginCache(): void {
  pluginCache = null;
  pluginCacheAt = 0;
}

export function requirePlugin(pluginId: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const plugins = await getPlugins();
      const plugin = plugins.find((p) => p.id === pluginId);

      if (!plugin || !plugin.enabled) {
        res.status(403).json({ message: `Extension "${pluginId}" non disponible` });
        return;
      }

      // Check plan eligibility
      const userPlan = (req as any).userPlan || 'free';
      const planOrder = ['free', 'starter', 'pro', 'lifetime'];
      const userLevel = planOrder.indexOf(userPlan);
      const requiredLevel = planOrder.indexOf(plugin.requiredPlan);

      if (userLevel < requiredLevel) {
        res.status(403).json({
          message: `Extension "${plugin.name}" nécessite le plan ${plugin.requiredPlan}`,
          requiredPlan: plugin.requiredPlan,
        });
        return;
      }

      next();
    } catch {
      res.status(500).json({ message: 'Erreur serveur (plugin check)' });
    }
  };
}
