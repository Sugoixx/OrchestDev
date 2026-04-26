/**
 * Coach middleware — Notaly
 *
 * Verifies that the authenticated user has the 'coach' role.
 * Must be used AFTER authMiddleware.
 */

import { Response, NextFunction } from 'express';
import type { AuthRequest } from './auth.js';
import User from '../models/User.js';

/**
 * Require role='coach'.
 */
export function requireCoach(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.status(401).json({ message: 'Non authentifié' });
    return;
  }

  if (req.currentUser.role !== 'coach') {
    res.status(403).json({ message: 'Accès réservé aux coachs' });
    return;
  }

  next();
}

/**
 * Require role='coach' or role='admin'.
 */
export function requireCoachOrAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    res.status(401).json({ message: 'Non authentifié' });
    return;
  }

  if (req.currentUser.role !== 'coach' && req.currentUser.role !== 'admin') {
    res.status(403).json({ message: 'Accès réservé aux coachs et administrateurs' });
    return;
  }

  next();
}

/**
 * Verify that the target user has consented to share data with their assigned coach.
 * Checks: user.assignedCoach === req.currentUser._id AND user.coachConsent.enabled
 * Optionally checks a specific category.
 */
export function verifyClientConsent(category?: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const coachId = req.currentUser?.user_id;
      const clientId = req.params.userId || req.params.clientId;

      if (!coachId || !clientId) {
        res.status(400).json({ message: 'Paramètres manquants' });
        return;
      }

      const client = await User.findById(clientId)
        .select('assignedCoach coachConsent')
        .lean();

      if (!client) {
        res.status(404).json({ message: 'Utilisateur non trouvé' });
        return;
      }

      if (!client.assignedCoach || client.assignedCoach.toString() !== coachId) {
        res.status(403).json({ message: 'Ce client ne vous est pas assigné' });
        return;
      }

      if (!client.coachConsent?.enabled) {
        res.status(403).json({ message: "L'utilisateur n'a pas consenti au partage de données" });
        return;
      }

      if (category && !client.coachConsent.sharedCategories.includes(category as any)) {
        res.status(403).json({ message: `L'utilisateur n'a pas consenti au partage de la catégorie: ${category}` });
        return;
      }

      next();
    } catch {
      res.status(500).json({ message: 'Erreur serveur' });
    }
  };
}
