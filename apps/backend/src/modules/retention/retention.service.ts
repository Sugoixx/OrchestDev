/**
 * Retention Service — Notaly
 *
 * Archival and deletion of expired data according to retention policies.
 */

import mongoose from 'mongoose';
import {
  RETENTION_POLICIES,
  RETENTION_BATCH_SIZE,
  AI_JOB_RAW_DATA_RETENTION_DAYS,
  type RetentionPolicy,
} from '../../config/retention.config.js';
import { logActivity } from '../activity-logs/activity-log.service.js';

interface ArchiveRecord {
  archived_at: string;
  archived_by: string;
  original_collection: string;
  data_type: string;
  data: any;
  metadata: {
    deletion_eligible_at?: string;
  };
}

// ─── Archive Expired Data ────────────────────────────────────

export async function archiveExpiredData(
  policy: RetentionPolicy,
): Promise<{ archived: number; error?: string }> {
  const db = mongoose.connection.db!;
  const now = new Date();
  const cutoffDate = new Date(now.getTime() - policy.retentionDays * 24 * 60 * 60 * 1000);
  const dateField = policy.retentionDateField || 'createdAt';

  try {
    const baseQuery: any = { [dateField]: { $lt: cutoffDate } };
    const query = policy.query ? { $and: [baseQuery, policy.query] } : baseQuery;

    let archived = 0;
    const cursor = db.collection(policy.collectionName).find(query).batchSize(RETENTION_BATCH_SIZE);

    let doc;
    while ((doc = await cursor.next()) !== null) {
      const archiveData: ArchiveRecord = {
        archived_at: now.toISOString(),
        archived_by: 'system',
        original_collection: policy.collectionName,
        data_type: policy.dataType,
        data: doc,
        metadata: {
          deletion_eligible_at: policy.deleteAfterArchiveDays
            ? new Date(now.getTime() + policy.deleteAfterArchiveDays * 24 * 60 * 60 * 1000).toISOString()
            : undefined,
        },
      };

      await db.collection('_archived').insertOne(archiveData as any);
      await db.collection(policy.collectionName).deleteOne({ _id: doc._id });
      archived++;

      if (archived % 100 === 0) {
        console.log(`[Retention] Archived ${archived} records from ${policy.collectionName}`);
      }
    }

    console.log(`[Retention] Archived ${archived} records from ${policy.collectionName}`);
    return { archived };
  } catch (err: any) {
    console.error(`[Retention] Error archiving ${policy.collectionName}:`, err);
    return { archived: 0, error: err.message };
  }
}

// ─── Purge Old Archives ──────────────────────────────────────

export async function purgeOldArchives(): Promise<{ purged: number; error?: string }> {
  const db = mongoose.connection.db!;
  const now = new Date();

  try {
    const result = await db.collection('_archived').deleteMany({
      'metadata.deletion_eligible_at': { $exists: true, $lt: now.toISOString() },
    });
    const purged = result.deletedCount || 0;
    console.log(`[Retention] Purged ${purged} old archive records`);
    return { purged };
  } catch (err: any) {
    console.error('[Retention] Error purging archives:', err);
    return { purged: 0, error: err.message };
  }
}

// ─── Run Complete Retention Job ──────────────────────────────

export async function runRetentionJob(): Promise<{
  success: boolean;
  summary: Record<string, any>;
  errors: string[];
}> {
  console.log('[Retention] Starting retention job...');
  const startTime = Date.now();
  const summary: Record<string, any> = {};
  const errors: string[] = [];

  // Process each retention policy
  for (const policy of RETENTION_POLICIES) {
    if (policy.archiveBeforeDeletion) {
      const result = await archiveExpiredData(policy);
      summary[policy.collectionName] = result;
      if (result.error) errors.push(`${policy.collectionName}: ${result.error}`);
    } else {
      // Direct deletion (no archival)
      try {
        const db = mongoose.connection.db!;
        const now = new Date();
        const cutoffDate = new Date(now.getTime() - policy.retentionDays * 24 * 60 * 60 * 1000);
        const dateField = policy.retentionDateField || 'createdAt';

        const query = policy.query
          ? { $and: [{ [dateField]: { $lt: cutoffDate } }, policy.query] }
          : { [dateField]: { $lt: cutoffDate } };

        const result = await db.collection(policy.collectionName).deleteMany(query);
        summary[policy.collectionName] = { deleted: result.deletedCount || 0 };
      } catch (err: any) {
        errors.push(`${policy.collectionName}: ${err.message}`);
      }
    }
  }

  // Purge expired raw AI data (rawInput/rawOutput) — 30 days
  const rawPurge = await purgeExpiredRawAIData();
  summary['aijobs_raw_purged'] = rawPurge;
  if (rawPurge.error) errors.push(`aijobs_raw: ${rawPurge.error}`);

  // Purge old archives
  const purgeResult = await purgeOldArchives();
  summary['_archived_purged'] = purgeResult;
  if (purgeResult.error) errors.push(`purge: ${purgeResult.error}`);

  const duration = (Date.now() - startTime) / 1000;
  console.log(`[Retention] Job completed in ${duration.toFixed(2)}s`);

  await logActivity({
    action: 'retention:job_completed',
    actorId: 'system',
    actorType: 'system',
    details: { duration, summary, errors },
  });

  return { success: errors.length === 0, summary, errors };
}

// ─── Purge Raw AI Data ───────────────────────────────────────

/**
 * Remove rawInput/rawOutput from AIJobs older than AI_JOB_RAW_DATA_RETENTION_DAYS.
 * The AIJob record itself is kept (billing audit); only raw prompts/responses are cleared.
 */
export async function purgeExpiredRawAIData(): Promise<{ purged: number; error?: string }> {
  const db = mongoose.connection.db!;
  const cutoff = new Date(Date.now() - AI_JOB_RAW_DATA_RETENTION_DAYS * 24 * 60 * 60 * 1000);

  try {
    const result = await db.collection('aijobs').updateMany(
      {
        completedAt: { $lt: cutoff },
        $or: [
          { 'rawInput.system': { $ne: null } },
          { rawOutput: { $ne: null } },
        ],
      },
      { $unset: { rawInput: '', rawOutput: '' } },
    );
    const purged = result.modifiedCount || 0;
    if (purged > 0) console.log(`[Retention] Purged rawInput/rawOutput from ${purged} AIJob(s) older than ${AI_JOB_RAW_DATA_RETENTION_DAYS}d`);
    return { purged };
  } catch (err: any) {
    console.error('[Retention] Error purging raw AI data:', err);
    return { purged: 0, error: err.message };
  }
}

// ─── Statistics ──────────────────────────────────────────────

export async function getRetentionStats(): Promise<{
  policies: number;
  archivedCount: number;
  archiveSize: string;
}> {
  const db = mongoose.connection.db!;

  try {
    const archivedCount = await db.collection('_archived').countDocuments();

    let archiveSize = 'N/A';
    try {
      const stats = await db.command({ collStats: '_archived' } as any);
      archiveSize = `${((stats.size || 0) / 1024 / 1024).toFixed(2)} MB`;
    } catch {
      // Collection may not exist yet
    }

    return {
      policies: RETENTION_POLICIES.length,
      archivedCount,
      archiveSize,
    };
  } catch (err: any) {
    console.error('[Retention] Error getting stats:', err);
    return {
      policies: RETENTION_POLICIES.length,
      archivedCount: 0,
      archiveSize: 'N/A',
    };
  }
}
