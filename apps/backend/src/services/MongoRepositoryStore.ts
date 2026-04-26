import { RepositoryConfigModel, type IRepositoryConfig } from "../domain/RepositoryConfigModel.js";
import {
  createRepositoryConfig,
  type RepositoryConfigInput
} from "../domain/repository.js";

export class MongoRepositoryStore {
  async create(input: RepositoryConfigInput) {
    const repository = createRepositoryConfig(input);
    const doc = await RepositoryConfigModel.create(repository);
    return doc.toObject() as unknown as IRepositoryConfig;
  }

  async list() {
    const docs = await RepositoryConfigModel.find().sort({ name: 1 }).lean();
    return docs as unknown as IRepositoryConfig[];
  }

  async get(id: string) {
    const doc = await RepositoryConfigModel.findOne({ id }).lean();
    return doc ? (doc as unknown as IRepositoryConfig) : null;
  }
}
