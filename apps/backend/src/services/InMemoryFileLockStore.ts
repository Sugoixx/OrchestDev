import type { IFileLock, LockStatus } from '../domain/fileLock.js';
import type { FileLockStore } from './file-lock-store.js';
import { createFileLock, releaseFileLock, isLockActive } from '../domain/fileLock.js';

export class InMemoryFileLockStore implements FileLockStore {
  #locks = new Map<string, IFileLock>();

  async create(lock: IFileLock): Promise<IFileLock> {
    this.#locks.set(lock.id, lock);
    return lock;
  }

  async get(id: string): Promise<IFileLock | null> {
    return this.#locks.get(id) || null;
  }

  async getByFile(filePath: string, activeOnly = false): Promise<IFileLock[]> {
    return Array.from(this.#locks.values()).filter(lock => {
      if (lock.filePath !== filePath) return false;
      if (activeOnly && !isLockActive(lock)) return false;
      return true;
    });
  }

  async getByJob(jobId: string): Promise<IFileLock[]> {
    return Array.from(this.#locks.values()).filter(lock => lock.jobId === jobId);
  }

  async release(id: string, reason?: string): Promise<IFileLock | null> {
    const lock = this.#locks.get(id);
    if (!lock) return null;
    const released = releaseFileLock(lock, reason);
    this.#locks.set(id, released);
    return released;
  }

  async releaseByJob(jobId: string, reason?: string): Promise<number> {
    let count = 0;
    for (const lock of this.#locks.values()) {
      if (lock.jobId === jobId && lock.status === 'active') {
        const released = releaseFileLock(lock, reason);
        this.#locks.set(lock.id, released);
        count++;
      }
    }
    return count;
  }

  async releaseStale(olderThanMinutes: number): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
    let count = 0;
    for (const lock of this.#locks.values()) {
      if (lock.status !== 'active') continue;
      if (lock.lockedAt < cutoff) {
        const released = releaseFileLock(lock, `Stale lock released after ${olderThanMinutes}min`);
        this.#locks.set(lock.id, released);
        count++;
      }
    }
    return count;
  }

  async extend(id: string, expiresAt: Date): Promise<IFileLock | null> {
    const lock = this.#locks.get(id);
    if (!lock) return null;
    const updated = { ...lock, expiresAt };
    this.#locks.set(id, updated);
    return updated;
  }
}
