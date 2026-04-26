/**
 * Admin middleware — Notaly
 *
 * Verifies that the authenticated user has the 'admin' role.
 * Must be used AFTER authMiddleware.
 */

import { Response, NextFunction } from 'express';
import type { AuthRequest } from './auth.js';

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.status(401).json({ message: 'Non authentifié' });
    return;
  }

  if (req.currentUser.role !== 'admin') {
    res.status(403).json({ message: 'Accès réservé aux administrateurs' });
    return;
  }

  next();
}
