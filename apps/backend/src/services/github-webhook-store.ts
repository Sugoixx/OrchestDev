import {
  createGitHubWebhookDelivery,
  type GitHubWebhookDeliveryInput,
  type StoredGitHubWebhookDelivery
} from "./github-webhook.js";

export class InMemoryGitHubWebhookDeliveryStore {
  #deliveries = new Map<string, StoredGitHubWebhookDelivery>();

  async record(input: GitHubWebhookDeliveryInput) {
    if (this.#deliveries.has(input.deliveryId)) {
      return {
        delivery: this.#deliveries.get(input.deliveryId)!,
        duplicate: true
      };
    }

    const delivery = createGitHubWebhookDelivery(input);
    this.#deliveries.set(delivery.deliveryId, delivery);
    return { delivery, duplicate: false };
  }
}
