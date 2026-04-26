/**
 * RGPD Routes — Notaly
 * Admin routes require auth. Self-service routes require user auth.
 */
import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.js';
import { requireAdmin } from '../../middleware/require-admin.js';
import {
  getStatus,
  putChecklistItem,
  postEncryptAll,
  getExport,
  getExportAdmin,
  postImport,
  postAnonymize,
  postDecrypt,
  postRgpdRequest,
  getRgpdRequests,
  patchRgpdRequest,
  getRetentionPolicy,
  putRetentionPolicy,
} from './rgpd.controller.js';

const router = Router();
router.use(authMiddleware);

// ─── Admin-only routes ───────────────────────────────────────
router.get('/status', requireAdmin, getStatus);
router.put('/checklist/:itemId', requireAdmin, putChecklistItem);
router.post('/encrypt-all', requireAdmin, postEncryptAll);
router.get('/export/:userId', requireAdmin, getExportAdmin);
router.post('/anonymize/:userId', requireAdmin, postAnonymize);
router.post('/decrypt/:entityType/:entityId', requireAdmin, postDecrypt);
router.get('/requests', requireAdmin, getRgpdRequests);
router.patch('/requests/:requestId', requireAdmin, patchRgpdRequest);
router.get('/retention/:userId', requireAdmin, getRetentionPolicy);

// ─── User self-service routes ────────────────────────────────
router.get('/export', getExport);
router.post('/import', postImport);
router.post('/requests', postRgpdRequest);
router.put('/retention', putRetentionPolicy);
router.put('/retention/:userId', requireAdmin, putRetentionPolicy);

export { router as rgpdRoutes };
