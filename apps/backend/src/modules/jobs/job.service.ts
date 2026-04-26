/**
 * Job Service — OrchestDev
 *
 * Service pour gérer les jobs de l'orchestrateur.
 * Utilise le modèle Job (Mongoose) avec workspaceId.
 */

import mongoose from 'mongoose';
import Job from '../../models/Job.js';
import { logActivity } from '../activity-logs/activity-log.service.js';

export interface CreateJobInput {
  jobId: string;
  trigger: string;
  repo: string;
  payload: Record<string, any>;
  workspaceId: string;
}

export interface JobFilter {
  status?: string;
  trigger?: string;
  workspaceId?: string;
  from?: Date;
  to?: Date;
  limit?: number;
  skip?: number;
}

/**
 * Create a new job
 */
export async function createJob(input: CreateJobInput) {
  const job = await Job.create({
    jobId: input.jobId,
    trigger: input.trigger,
    repo: input.repo,
    payload: input.payload,
    status: 'queued',
    events: [{ event: 'created', timestamp: new Date() }],
    workspaceId: input.workspaceId,
  });

  await logActivity({
    action: 'job.created',
    actorId: 'system',
    actorType: 'system',
    details: { jobId: input.jobId, trigger: input.trigger },
    workspaceId: input.workspaceId,
  });

  return job;
}

/**
 * Get job by ID
 */
export async function getJob(jobId: string, workspaceId?: string) {
  const query: Record<string, any> = { jobId };
  if (workspaceId) query.workspaceId = workspaceId;
  return Job.findOne(query).lean();
}

/**
 * List jobs with filters
 */
export async function listJobs(filter: JobFilter = {}) {
  const query: Record<string, any> = {};

  if (filter.status) query.status = filter.status;
  if (filter.trigger) query.trigger = filter.trigger;
  if (filter.workspaceId) query.workspaceId = filter.workspaceId;

  if (filter.from || filter.to) {
    query.createdAt = {};
    if (filter.from) query.createdAt.$gte = filter.from;
    if (filter.to) query.createdAt.$lte = filter.to;
  }

  const limit = Math.min(filter.limit || 50, 200);
  const skip = filter.skip || 0;

  const [jobs, total] = await Promise.all([
    Job.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Job.countDocuments(query),
  ]);

  return { jobs, total };
}

/**
 * Update job status
 */
export async function updateJobStatus(
  jobId: string,
  status: 'queued' | 'running' | 'completed' | 'failed',
  result?: any,
  error?: string
) {
  const update: Record<string, any> = {
    status,
    $push: { events: { event: status, timestamp: new Date(), data: result } },
  };
  if (result) update.result = result;
  if (error) update.error = error;

  return Job.findOneAndUpdate({ jobId }, update, { new: true }).lean();
}

/**
 * Get job stats
 */
export async function getJobStats(workspaceId?: string) {
  const match: Record<string, any> = {};
  if (workspaceId) match.workspaceId = workspaceId;

  const [total, byStatus, byTrigger] = await Promise.all([
    Job.countDocuments(match),
    Job.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Job.aggregate([{ $match: match }, { $group: { _id: '$trigger', count: { $sum: 1 } } }]),
  ]);

  return {
    total,
    byStatus: Object.fromEntries(byStatus.map((item: any) => [item._id, item.count])),
    byTrigger: Object.fromEntries(byTrigger.map((item: any) => [item._id, item.count])),
  };
}
