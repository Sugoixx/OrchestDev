export class InMemoryQueue {
  #processor = null;
  #pending = [];
  #active = false;

  registerProcessor(processor: (job: any) => Promise<void>) {
    this.#processor = processor;
    this.#drain();
  }

  async enqueue(job: any) {
    this.#pending.push(job);
    setTimeout(() => this.#drain(), 0);
  }

  async #drain() {
    if (this.#active || !this.#processor) return;
    this.#active = true;
    while (this.#pending.length > 0) {
      const job = this.#pending.shift();
      if (job) await this.#processor(job);
    }
    this.#active = false;
  }
}
