import { JobModel, IJob } from "../domain/JobModel.js";
import { appendJobEvent } from "../domain/job.js";

export class MongoJobStore {
  async create(job: Omit<IJob, "_id">) {
    const doc = await JobModel.create(job);
    return doc.toObject() as unknown as IJob;
  }

  async list() {
    const docs = await JobModel.find().sort({ createdAt: -1 }).lean();
    return docs as unknown as IJob[];
  }

  async get(id: string) {
    const doc = await JobModel.findOne({ id }).lean();
    return doc ? (doc as unknown as IJob) : null;
  }

  async update(id: string, patch: Partial<IJob>) {
    const doc = await JobModel.findOneAndUpdate(
      { id },
      { $set: { ...patch, updatedAt: new Date().toISOString() } },
      { new: true, lean: true }
    );
    return doc ? (doc as unknown as IJob) : null;
  }

  async addEvent(id: string, event: Parameters<typeof appendJobEvent>[1]) {
    const job = await this.get(id);
    if (!job) return null;

    const updated = appendJobEvent(job, event);
    const { events, ...fields } = updated;
    const doc = await JobModel.findOneAndUpdate(
      { id },
      {
        $set: {
          ...fields,
          updatedAt: new Date().toISOString()
        },
        $push: { events: events[events.length - 1] }
      },
      { new: true, lean: true }
    );
    return doc ? (doc as unknown as IJob) : null;
  }
}
