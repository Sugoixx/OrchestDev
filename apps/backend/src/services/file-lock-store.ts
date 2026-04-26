import type { IFileLock, LockStatus } from '../domain/fileLock.js';

export interface FileLockStore {
  create(lock: IFileLock): Promise<IFileLock>;
  get(id: string): Promise<IFileLock | null>;
  getByFile(filePath: string, activeOnly?: boolean): Promise<IFileLock[]>;
  getByJob(jobId: string): Promise<IFileLock[]>;
  release(id: string, reason?: string): Promise<IFileLock | null>;
  releaseByJob(jobId: string, reason?: string): Promise<number>;
  releaseStale(olderThanMinutes: number): Promise<number>;
  extend(id: string, expiresAt: Date): Promise<IFileLock | null>;
}
