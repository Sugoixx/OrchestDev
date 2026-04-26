import { randomUUID } from 'node:crypto';

export type LockStatus = 'active' | 'released' | 'expired' | 'force_released';

export interface IFileLock {
  id: string;
  jobId: string;
  filePath: string;
  lockedByAgent: string;
  lockedAt: Date;
  expiresAt?: Date;
  reason?: string;
  status: LockStatus;
}

export function createFileLock(params: {
  jobId: string;
  filePath: string;
  lockedByAgent: string;
  expiresAt?: Date;
  reason?: string;
}): IFileLock {
  return {
    id: randomUUID(),
    jobId: params.jobId,
    filePath: params.filePath,
    lockedByAgent: params.lockedByAgent,
    lockedAt: new Date(),
    expiresAt: params.expiresAt,
    reason: params.reason,
    status: 'active'
  };
}

export function releaseFileLock(lock: IFileLock, reason?: string): IFileLock {
  return {
    ...lock,
    status: 'released' as LockStatus,
    reason: reason ?? lock.reason
  };
}

export function isLockActive(lock: IFileLock): boolean {
  if (lock.status !== 'active') return false;
  if (lock.expiresAt && new Date() > lock.expiresAt) return false;
  return true;
}
