import type { IFileLock } from '../domain/fileLock.js';
import type { FileLockStore } from './file-lock-store.js';
import { createFileLock, isLockActive } from '../domain/fileLock.js';

export class FileLockService {
  private store: FileLockStore;
  private jobStore: { get(id: string): Promise<any> };
  private defaultTtlMinutes = 30;

  constructor(store: FileLockStore, jobStore: { get(id: string): Promise<any> }) {
    this.store = store;
    this.jobStore = jobStore;
  }

  async acquireLock(params: {
    jobId: string;
    filePath: string;
    agent: string;
    reason?: string;
    ttlMinutes?: number;
  }): Promise<IFileLock | null> {
    // Check for existing active lock
    const existingLocks = await this.store.getByFile(params.filePath, true);
    if (existingLocks.length > 0) {
      const lock = existingLocks[0];
      if (lock.jobId !== params.jobId) {
        return null; // Locked by another job
      }
      // Same job, extend the lock
      return this.store.extend(lock.id, this.#computeExpiry(params.ttlMinutes));
    }

    // Create new lock
    const lock = createFileLock({
      jobId: params.jobId,
      filePath: params.filePath,
      lockedByAgent: params.agent,
      expiresAt: this.#computeExpiry(params.ttlMinutes),
      reason: params.reason
    });

    return this.store.create(lock);
  }

  async releaseLock(jobId: string, filePath?: string, reason?: string): Promise<number> {
    if (filePath) {
      const locks = await this.store.getByFile(filePath, true);
      const lock = locks.find(l => l.jobId === jobId);
      if (lock) {
        await this.store.release(lock.id, reason);
        return 1;
      }
      return 0;
    } else {
      return this.store.releaseByJob(jobId, reason);
    }
  }

  async validateLocks(jobId: string, files: string[]): Promise<{ valid: boolean; lockedBy?: string }> {
    for (const file of files) {
      const locks = await this.store.getByFile(file, true);
      const lock = locks[0];
      if (!lock) {
        return { valid: false, lockedBy: null }; // No lock at all
      }
      if (lock.jobId !== jobId) {
        return { valid: false, lockedBy: lock.lockedByAgent };
      }
    }
    return { valid: true };
  }

  async forceRelease(jobId: string, reason?: string): Promise<number> {
    return this.store.releaseByJob(jobId, reason || 'Force release');
  }

  async cleanStaleLocks(olderThanMinutes?: number): Promise<number> {
    const ttl = olderThanMinutes || this.defaultTtlMinutes;
    return this.store.releaseStale(ttl);
  }

  async getJobLocks(jobId: string): Promise<IFileLock[]> {
    return this.store.getByJob(jobId);
  }

  async getFileLocks(filePath: string, activeOnly = false): Promise<IFileLock[]> {
    return this.store.getByFile(filePath, activeOnly);
  }

  #computeExpiry(ttlMinutes?: number): Date {
    const ttl = ttlMinutes || this.defaultTtlMinutes;
    return new Date(Date.now() + ttl * 60 * 1000);
  }
}
