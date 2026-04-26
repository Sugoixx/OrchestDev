/**
 * Retention & Cleanup Routes — Notaly (admin-only)
 */
import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.js';
import { requireAdmin } from '../../middleware/require-admin.js';
import {
  getPolicies,
  getStats,
  postRun,
  handleGetCleanupStats,
  handleGetInactivePreview,
  handleRunCleanup,
  handleGetCleanupHistory,
  handleExportCleanup,
} from './retention.controller.js';

const router = Router();
router.use(authMiddleware);
router.use(requireAdmin);

/** GET /api/retention/policies */
router.get('/policies', getPolicies);

/** GET /api/retention/stats */
router.get('/stats', getStats);

/** POST /api/retention/run — Manually trigger retention job only */
router.post('/run', postRun);

/** GET /api/retention/cleanup/stats — Full cleanup dashboard stats */
router.get('/cleanup/stats', handleGetCleanupStats);

/** GET /api/retention/cleanup/inactive-preview — Paginated inactive users */
router.get('/cleanup/inactive-preview', handleGetInactivePreview);

/** POST /api/retention/cleanup/run — Trigger full cleanup (retention + inactivity) */
router.post('/cleanup/run', handleRunCleanup);

/** GET /api/retention/cleanup/history — Job execution history */
router.get('/cleanup/history', handleGetCleanupHistory);

/** GET /api/retention/cleanup/export — CSV export */
router.get('/cleanup/export', handleExportCleanup);

export { router as retentionRoutes };
