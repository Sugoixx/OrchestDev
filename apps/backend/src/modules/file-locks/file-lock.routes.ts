import { Router } from 'express';
import type { Request, Response } from 'express';
import { FileLockService } from '../../services/file-lock.service.js';

export function createFileLockRoutes(service: FileLockService): Router {
  const router = Router();

  // POST /api/locks/acquire
  router.post('/acquire', async (req: Request, res: Response) => {
    try {
      const { jobId, filePath, agent, reason, ttlMinutes } = req.body;
      if (!jobId || !filePath || !agent) {
        return res.status(400).json({ error: 'jobId, filePath, and agent are required' });
      }
      const lock = await service.acquireLock({ jobId, filePath, agent, reason, ttlMinutes });
      if (!lock) {
        const validation = await service.validateLocks(jobId, [filePath]);
        return validation.valid
          ? res.status(409).json({ error: 'File already locked' })
          : res.status(409).json({ error: 'File locked by another agent', lockedBy: validation.lockedBy });
      }
      return res.status(201).json({ lock });
    } catch (err) {
      console.error('Failed to acquire lock:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /api/locks/release
  router.post('/release', async (req: Request, res: Response) => {
    try {
      const { jobId, filePath, reason } = req.body;
      if (!jobId) {
        return res.status(400).json({ error: 'jobId is required' });
      }
      const count = await service.releaseLock(jobId, filePath, reason);
      return res.json({ released: count });
    } catch (err) {
      console.error('Failed to release locks:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/locks/job/:jobId
  router.get('/job/:jobId', async (req: Request, res: Response) => {
    try {
      const jobId = extractParam(req.params, 'jobId');
      if (!jobId) return res.status(400).json({ error: 'jobId required' });
      const locks = await service.getJobLocks(jobId);
      return res.json({ locks });
    } catch (err) {
      console.error('Failed to get job locks:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/locks/file/:filePath?active=true
  router.get('/file/:filePath', async (req: Request, res: Response) => {
    try {
      const filePath = extractParam(req.params, 'filePath');
      if (!filePath) return res.status(400).json({ error: 'filePath required' });
      const active = req.query.active === 'true';
      const locks = await service.getFileLocks(filePath, active);
      return res.json({ locks });
    } catch (err) {
      console.error('Failed to get file locks:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /api/locks/clean-stale
  router.post('/clean-stale', async (req: Request, res: Response) => {
    try {
      const { olderThanMinutes } = req.body;
      const count = await service.cleanStaleLocks(olderThanMinutes);
      return res.json({ cleaned: count });
    } catch (err) {
      console.error('Failed to clean stale locks:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

function extractParam(params: { [key: string]: string | string[] }, key: string): string | undefined {
  const val = params[key];
  if (Array.isArray(val)) return val[0];
  return val;
}
