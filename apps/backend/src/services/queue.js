export class InMemoryQueue {
  #processor;
  #pending = [];
  #active = false;

  registerProcessor(processor) {
    this.#processor = processor;
    this.#drain();
  }

  async enqueue(job) {
    this.#pending.push(job);
    setTimeout(() => this.#drain(), 0);
  }

  async #drain() {
    if (this.#active || !this.#processor) {
      return;
    }

    this.#active = true;
    while (this.#pending.length > 0) {
      const job = this.#pending.shift();
      await this.#processor(job);
    }
    this.#active = false;
  }
}
