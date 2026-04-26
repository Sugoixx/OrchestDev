import { FileLockModel, IFileLock } from '../models/FileLockModel.js';
import type { FileLockStore } from './file-lock-store.js';
import { createFileLock } from '../domain/fileLock.js';

export class MongoFileLockStore implements FileLockStore {
  async create(lock: IFileLock): Promise<IFileLock> {
    const doc = new FileLockModel(lock);
    await doc.save();
    return doc.toObject() as IFileLock;
  }

  async get(id: string): Promise<IFileLock | null> {
    const doc = await FileLockModel.findById(id);
    return doc ? (doc.toObject() as IFileLock) : null;
  }

  async getByFile(filePath: string, activeOnly = false): Promise<IFileLock[]> {
    const query = activeOnly ? { filePath, status: 'active' } : { filePath };
    const docs = await FileLockModel.find(query).sort({ lockedAt: -1 });
    return docs.map(d => d.toObject() as IFileLock);
  }

  async getByJob(jobId: string): Promise<IFileLock[]> {
    const docs = await FileLockModel.find({ jobId }).sort({ lockedAt: -1 });
    return docs.map(d => d.toObject() as IFileLock);
  }

  async release(id: string, reason?: string): Promise<IFileLock | null> {
    const doc = await FileLockModel.findByIdAndUpdate(
      id,
      { $set: { status: 'released', reason: reason || undefined } },
      { new: true }
    );
    return doc ? (doc.toObject() as IFileLock) : null;
  }

  async releaseByJob(jobId: string, reason?: string): Promise<number> {
    const result = await FileLockModel.updateMany(
      { jobId, status: 'active' },
      { $set: { status: 'released', reason: reason || undefined } }
    );
    return result.modifiedCount || 0;
  }

  async releaseStale(olderThanMinutes: number): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
    const result = await FileLockModel.updateMany(
      { status: 'active', lockedAt: { $lt: cutoff } },
      { $set: { status: 'expired', reason: `Stale lock released after ${olderThanMinutes}min` } }
    );
    return result.modifiedCount || 0;
  }

  async extend(id: string, expiresAt: Date): Promise<IFileLock | null> {
    const doc = await FileLockModel.findByIdAndUpdate(
      id,
      { $set: { expiresAt } },
      { new: true }
    );
    return doc ? (doc.toObject() as IFileLock) : null;
  }
}
