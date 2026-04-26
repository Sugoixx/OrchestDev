/**
 * Maintenance Mode Middleware — Notaly
 *
 * When maintenance mode is enabled in AppConfig, blocks all API requests
 * except admin routes and health check with a 503 response.
 */

import type { Request, Response, NextFunction } from 'express';
import AppConfig from '../models/AppConfig.js';

let cachedMaintenanceMode = false;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 10_000; // 10 seconds

async function isMaintenanceMode(): Promise<boolean> {
  const now = Date.now();
  if (now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedMaintenanceMode;
  }
  const config = await AppConfig.getConfig();
  cachedMaintenanceMode = config.features?.maintenanceMode === true;
  cacheTimestamp = now;
  return cachedMaintenanceMode;
}

/** Call after admin changes to invalidate the cache immediately */
export function invalidateMaintenanceCache(): void {
  cacheTimestamp = 0;
}

export async function maintenanceMiddleware(req: Request, res: Response, next: NextFunction) {
  // Always allow admin routes, health check, and login (admin needs to log in to disable maintenance)
  if (
    req.path.startsWith('/admin') ||
    req.path === '/health' ||
    req.path === '/auth/login' ||
    req.path === '/auth/mfa/verify'
  ) {
    next();
    return;
  }

  const maintenance = await isMaintenanceMode();
  if (maintenance) {
    res.status(503).json({ message: 'Application en maintenance. Veuillez réessayer plus tard.' });
    return;
  }

  next();
}
