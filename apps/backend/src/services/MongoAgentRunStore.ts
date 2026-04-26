import type { IAgentRun } from '../domain/agentRun.js';
import type { AgentRunStore } from './agent-run-store.js';
import { AgentRunModel } from '../models/AgentRunModel.js';

export class MongoAgentRunStore implements AgentRunStore {
  async create(run: IAgentRun): Promise<IAgentRun> {
    const doc = new AgentRunModel(run);
    await doc.save();
    return doc.toObject() as IAgentRun;
  }

  async get(id: string): Promise<IAgentRun | null> {
    const doc = await AgentRunModel.findById(id);
    return doc ? (doc.toObject() as IAgentRun) : null;
  }

  async update(id: string, patch: Partial<IAgentRun>): Promise<IAgentRun | null> {
    const doc = await AgentRunModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
    return doc ? (doc.toObject() as IAgentRun) : null;
  }

  async listByJob(jobId: string): Promise<IAgentRun[]> {
    const docs = await AgentRunModel.find({ jobId }).sort({ startedAt: 1 });
    return docs.map(d => d.toObject() as IAgentRun);
  }

  async listRecent(limit = 100): Promise<IAgentRun[]> {
    const docs = await AgentRunModel.find()
      .sort({ startedAt: -1 })
      .limit(limit);
    return docs.map(d => d.toObject() as IAgentRun);
  }
}
