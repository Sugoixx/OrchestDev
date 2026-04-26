import { Schema, model } from "mongoose";

export interface IGitHubWebhookDelivery {
  deliveryId: string;
  eventType: string;
  repository: string;
  trigger: string;
  payload: Record<string, unknown>;
  receivedAt: string;
}

const GitHubWebhookDeliverySchema = new Schema<IGitHubWebhookDelivery>(
  {
    deliveryId: { type: String, required: true, unique: true },
    eventType: { type: String, required: true },
    repository: { type: String, required: true },
    trigger: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    receivedAt: { type: String, required: true }
  },
  {
    timestamps: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

GitHubWebhookDeliverySchema.index({ repository: 1, receivedAt: -1 });
GitHubWebhookDeliverySchema.index({ eventType: 1 });

export const GitHubWebhookDeliveryModel = model<IGitHubWebhookDelivery>(
  "GitHubWebhookDelivery",
  GitHubWebhookDeliverySchema
);
