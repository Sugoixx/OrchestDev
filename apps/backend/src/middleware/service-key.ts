/**
 * Service Key Middleware — Notaly
 *
 * Allows machine-to-machine access (n8n, CI/CD) via API keys.
 * Keys can be:
 *   1. Legacy env var: N8N_SERVICE_KEY (backward compat)
 *   2. DB-managed: ServiceKey model (created via admin dashboard)
 *
 * Header: x-notaly-api-key: <key>
 * Must grant admin-level access so it can reach /api/admin/* routes.
 */

import { Response, NextFunction } from 'express';
import crypto from 'crypto';
import type { AuthRequest } from './auth.js';
import ServiceKey from '../models/ServiceKey.js';

const N8N_SERVICE_KEY = process.env.N8N_SERVICE_KEY || '';

/**
 * Middleware that accepts `x-notaly-api-key` header as an alternative
 * to JWT auth+admin. Checks legacy env var first, then DB-managed keys.
 * If the key matches, sets req.currentUser as a synthetic admin.
 *
 * If the header is absent, falls through to next() so normal
 * JWT auth can handle the request.
 */
export function serviceKeyOrAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-notaly-api-key'] as string | undefined;

  if (!apiKey) {
    // No API key header → fall through to normal JWT auth
    next();
    return;
  }

  // 1. Check legacy env var (constant-time)
  if (N8N_SERVICE_KEY) {
    const keyBuffer = Buffer.from(apiKey);
    const expectedBuffer = Buffer.from(N8N_SERVICE_KEY);

    if (keyBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(keyBuffer, expectedBuffer)) {
      req.userId = 'service:n8n';
      req.currentUser = {
        user_id: 'service:n8n',
        email: 'n8n@notaly.internal',
        role: 'admin',
        session_id: 'service',
        language: 'fr',
      };
      next();
      return;
    }
  }

  // 2. Check DB-managed keys
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
  ServiceKey.findOneAndUpdate(
    { keyHash, status: 'active' },
    { lastUsedAt: new Date() },
    { new: true }
  ).then(serviceKey => {
    if (serviceKey) {
      req.userId = `service:${serviceKey.name}`;
      req.currentUser = {
        user_id: `service:${serviceKey._id}`,
        email: `${serviceKey.name.toLowerCase().replace(/\s+/g, '-')}@notaly.internal`,
        role: 'admin',
        session_id: 'service',
        language: 'fr',
      };
      next();
      return;
    }

    res.status(401).json({ message: 'Clé API invalide' });
  }).catch(() => {
    res.status(500).json({ message: 'Erreur serveur' });
  });
}
