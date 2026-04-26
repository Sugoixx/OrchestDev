/**
 * Job Routes — OrchestDev
 */

import { Router, Response } from 'express';
import { authMiddleware, AuthRequest } from '../../middleware/auth.js';
import { requireAdmin } from '../../middleware/require-admin.js';
import { createJob, getJob, listJobs, updateJobStatus, getJobStats } from './job.service.js';
import { v4 as uuidv4 } from 'uuid';

const router = Router();
router.use(authMiddleware);

/**
 * GET /api/jobs
 * List jobs with filters
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const filters = {
      status: req.query.status as string,
      trigger: req.query.trigger as string,
      workspaceId: req.query.workspaceId as string || req.currentUser?.workspaceId,
      from: req.query.from ? new Date(req.query.from as string) : undefined,
      to: req.query.to ? new Date(req.query.to as string) : undefined,
      limit: parseInt(req.query.limit as string) || 50,
      skip: parseInt(req.query.skip as string) || 0,
    };

    const { jobs, total } = await listJobs(filters);
    res.json({ jobs, total, limit: filters.limit, skip: filters.skip });
  } catch (error) {
    console.error('[jobs]', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * GET /api/jobs/:id
 * Get job by ID
 */
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const job = await getJob(req.params.id, req.currentUser?.workspaceId);
    if (!job) return res.status(404).json({ message: 'Job not found' });
    res.json({ job });
  } catch (error) {
    console.error('[jobs]', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * POST /api/jobs
 * Create a new job
 */
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { trigger, repo, payload } = req.body;
    if (!trigger) return res.status(400).json({ message: 'trigger is required' });

    const job = await createJob({
      jobId: uuidv4(),
      trigger,
      repo: repo || 'local',
      payload: payload || {},
      workspaceId: req.currentUser?.workspaceId || 'default',
    });

    res.status(201).json({ job });
  } catch (error) {
    console.error('[jobs]', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * PATCH /api/jobs/:id/status
 * Update job status (admin only)
 */
router.patch('/:id/status', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { status, result, error } = req.body;
    if (!['queued', 'running', 'completed', 'failed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const job = await updateJobStatus(req.params.id, status, result, error);
    if (!job) return res.status(404).json({ message: 'Job not found' });
    res.json({ job });
  } catch (error) {
    console.error('[jobs]', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

/**
 * GET /api/jobs/stats
 * Get job statistics
 */
router.get('/stats', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const workspaceId = req.query.workspaceId as string;
    const stats = await getJobStats(workspaceId);
    res.json(stats);
  } catch (error) {
    console.error('[jobs:stats]', error);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

export { router as jobRoutes };
