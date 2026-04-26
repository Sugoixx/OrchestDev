import mongoose, { Schema, model } from "mongoose";
import type { RepositoryTrigger } from "./repository.js";

export interface IRepositoryConfig {
  id: string;
  name: string;
  repoUrl: string;
  localPath: string;
  defaultBranch: string;
  githubAuthRef: string | null;
  enabledTriggers: RepositoryTrigger[];
  createdAt: string;
  updatedAt: string;
}

const RepositoryConfigSchema = new Schema<IRepositoryConfig>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    repoUrl: { type: String, required: true },
    localPath: { type: String, required: true },
    defaultBranch: { type: String, required: true, default: "main" },
    githubAuthRef: { type: String, default: null },
    enabledTriggers: {
      type: [String],
      default: ["github_push", "backlog_update", "manual_dashboard_action"],
      enum: ["github_push", "backlog_update", "manual_dashboard_action", "scheduled_scan"]
    },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true }
  },
  {
    timestamps: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

RepositoryConfigSchema.index({ repoUrl: 1 });
RepositoryConfigSchema.index({ name: 1 });

export const RepositoryConfigModel = model<IRepositoryConfig>(
  "RepositoryConfig",
  RepositoryConfigSchema
);
