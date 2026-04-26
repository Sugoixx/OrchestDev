import { GitHubWebhookDeliveryModel } from "../domain/GitHubWebhookDeliveryModel.js";
import {
  createGitHubWebhookDelivery,
  type GitHubWebhookDeliveryInput
} from "./github-webhook.js";

export class MongoGitHubWebhookDeliveryStore {
  async record(input: GitHubWebhookDeliveryInput) {
    const delivery = createGitHubWebhookDelivery(input);

    try {
      const doc = await GitHubWebhookDeliveryModel.create(delivery);
      return { delivery: doc.toObject(), duplicate: false };
    } catch (error: any) {
      if (error?.code !== 11000) {
        throw error;
      }

      const existing = await GitHubWebhookDeliveryModel.findOne({
        deliveryId: delivery.deliveryId
      }).lean();

      if (!existing) {
        throw error;
      }

      return { delivery: existing, duplicate: true };
    }
  }
}
