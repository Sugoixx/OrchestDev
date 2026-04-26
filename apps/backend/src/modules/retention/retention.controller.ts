/**
 * Retention & Cleanup Controller — Notaly
 */
import type { Response } from 'express';
import type { AuthRequest } from '../../middleware/auth.js';
import { RETENTION_POLICIES } from '../../config/retention.config.js';
import { runRetentionJob, getRetentionStats } from './retention.service.js';
import {
  getInactivityStats,
  getInactiveUsersPreview,
  processInactiveCleanup,
} from '../../services/inactivity-cleanup.service.js';
import { logActivity } from '../activity-logs/activity-log.service.js';
import mongoose from 'mongoose';
import User from '../../models/User.js';

/** GET /api/retention/policies */
export async function getPolicies(_req: AuthRequest, res: Response) {
  try {
    res.json({ success: true, data: RETENTION_POLICIES });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/retention/stats */
export async function getStats(_req: AuthRequest, res: Response) {
  try {
    const stats = await getRetentionStats();
    res.json({ success: true, data: stats });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** POST /api/retention/run */
export async function postRun(_req: AuthRequest, res: Response) {
  try {
    const result = await runRetentionJob();
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/retention/cleanup/stats — Full cleanup dashboard stats */
export async function handleGetCleanupStats(_req: AuthRequest, res: Response) {
  try {
    const db = mongoose.connection.db!;

    const [retentionStats, inactivityStats, anonymizedBuckets, archiveSize] = await Promise.all([
      getRetentionStats(),
      getInactivityStats(),

      // Anonymized users by age bucket
      (async () => {
        const now = Date.now();
        const d30 = new Date(now - 30 * 24 * 60 * 60 * 1000);
        const d90 = new Date(now - 90 * 24 * 60 * 60 * 1000);
        const d365 = new Date(now - 365 * 24 * 60 * 60 * 1000);

        const [total, lt30, lt90, lt365] = await Promise.all([
          User.countDocuments({ status: 'deleted' }),
          User.countDocuments({ status: 'deleted', updatedAt: { $gte: d30 } }),
          User.countDocuments({ status: 'deleted', updatedAt: { $gte: d90, $lt: d30 } }),
          User.countDocuments({ status: 'deleted', updatedAt: { $gte: d365, $lt: d90 } }),
        ]);
        const older = total - lt30 - lt90 - lt365;
        return { total, lt30, lt90, lt365, older };
      })(),

      // Archive collection size
      (async () => {
        try {
          const stats = await db.command({ collStats: '_archived' } as any);
          return {
            count: stats.count || 0,
            sizeBytes: stats.size || 0,
            sizeMB: `${((stats.size || 0) / 1024 / 1024).toFixed(2)} MB`,
          };
        } catch {
          return { count: 0, sizeBytes: 0, sizeMB: '0 MB' };
        }
      })(),
    ]);

    // Get last retention job execution from activity logs
    const lastJob = await db.collection('activity_logs')
      .find({ action: { $in: ['retention:job_completed', 'inactivity:job_completed'] } })
      .sort({ timestamp: -1 })
      .limit(2)
      .toArray();

    res.json({
      success: true,
      data: {
        retention: retentionStats,
        inactivity: inactivityStats,
        anonymized: anonymizedBuckets,
        archive: archiveSize,
        lastRetentionJob: lastJob.find((j: any) => j.action === 'retention:job_completed') || null,
        lastInactivityJob: lastJob.find((j: any) => j.action === 'inactivity:job_completed') || null,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/retention/cleanup/inactive-preview — Paginated inactive users list */
export async function handleGetInactivePreview(req: AuthRequest, res: Response) {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
    const data = await getInactiveUsersPreview(page, limit);
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** POST /api/retention/cleanup/run — Trigger full cleanup (retention + inactivity) */
export async function handleRunCleanup(_req: AuthRequest, res: Response) {
  try {
    const [retentionResult, inactivityResult] = await Promise.all([
      runRetentionJob(),
      processInactiveCleanup(),
    ]);

    await logActivity({
      action: 'cleanup:manual_trigger',
      actorId: _req.userId || 'system',
      actorType: 'admin',
      details: { retentionResult, inactivityResult },
    });

    res.json({
      success: true,
      data: { retention: retentionResult, inactivity: inactivityResult },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/retention/cleanup/history — Job execution history (last 30 days) */
export async function handleGetCleanupHistory(_req: AuthRequest, res: Response) {
  try {
    const db = mongoose.connection.db!;
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const logs = await db.collection('activity_logs')
      .find({
        action: {
          $in: [
            'retention:job_completed',
            'inactivity:job_completed',
            'inactivity:warning_sent',
            'inactivity:cleanup_completed',
            'cleanup:manual_trigger',
          ],
        },
        timestamp: { $gte: since },
      })
      .sort({ timestamp: -1 })
      .limit(100)
      .toArray();

    // Aggregate daily counts for chart
    const dailyCounts: Record<string, { date: string; archived: number; purged: number; warned: number; cleaned: number }> = {};
    for (const log of logs) {
      const date = new Date(log.timestamp).toISOString().split('T')[0];
      if (!dailyCounts[date]) {
        dailyCounts[date] = { date, archived: 0, purged: 0, warned: 0, cleaned: 0 };
      }
      const d = log.details || {};
      if (log.action === 'retention:job_completed' && d.summary) {
        for (const [, val] of Object.entries(d.summary)) {
          const v = val as any;
          dailyCounts[date].archived += v.archived || 0;
          dailyCounts[date].purged += v.purged || 0;
        }
      }
      if (log.action === 'inactivity:warning_sent') dailyCounts[date].warned++;
      if (log.action === 'inactivity:cleanup_completed') dailyCounts[date].cleaned++;
    }

    const trend = Object.values(dailyCounts).sort((a, b) => a.date.localeCompare(b.date));

    res.json({ success: true, data: { logs, trend } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/** GET /api/retention/cleanup/export — CSV export of cleanup data */
export async function handleExportCleanup(_req: AuthRequest, res: Response) {
  try {
    const { users } = await getInactiveUsersPreview(1, 1000);

    const header = 'ID,Nom,Email,Plan,Dernière activité,Alerte envoyée,Jours inactif,Statut\n';
    const rows = users.map((u) =>
      `${u._id},"${u.name}","${u.email}",${u.plan},${new Date(u.lastActivityAt).toISOString()},${u.inactivityWarningAt ? new Date(u.inactivityWarningAt).toISOString() : ''},${u.inactivityDays},${u.status}`,
    ).join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=cleanup-export-${new Date().toISOString().split('T')[0]}.csv`);
    res.send('\uFEFF' + header + rows); // BOM for Excel UTF-8
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
}
