/**
 * Activity Logs Controller — Notaly
 */
import type { Response } from 'express';
import type { AuthRequest } from '../../middleware/auth.js';
import { getActivityLogs, getActivityStats } from './activity-log.service.js';

/** GET /api/activity-logs */
export async function getLogs(req: AuthRequest, res: Response) {
  try {
    const result = await getActivityLogs({
      action: req.query.action as string,
      actorId: req.query.actorId as string,
      actorType: req.query.actorType as string,
      severity: req.query.severity as string,
      from: req.query.from as string,
      to: req.query.to as string,
      limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
      skip: req.query.skip ? parseInt(req.query.skip as string, 10) : undefined,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/activity-logs/stats */
export async function getStats(_req: AuthRequest, res: Response) {
  try {
    const stats = await getActivityStats();
    res.json({ success: true, data: stats });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}
