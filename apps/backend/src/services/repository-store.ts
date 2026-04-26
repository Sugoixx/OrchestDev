import {
  createRepositoryConfig,
  type RepositoryConfig,
  type RepositoryConfigInput
} from "../domain/repository.js";

export class InMemoryRepositoryStore {
  #repositories = new Map<string, RepositoryConfig>();

  async create(input: RepositoryConfigInput) {
    const repository = createRepositoryConfig(input);
    this.#repositories.set(repository.id, repository);
    return repository;
  }

  async list() {
    return [...this.#repositories.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async get(id: string) {
    return this.#repositories.get(id) || null;
  }
}
