import { Schema, model } from "mongoose";

export interface IJob {
  id: string;
  trigger: string;
  repo: string;
  payload: Record<string, unknown>;
  status: "queued" | "running" | "completed" | "failed" | "blocked";
  selectedTask: Record<string, unknown> | null;
  activeAgent: string | null;
  modelUsed: string | null;
  estimatedCostUsd: number;
  lockedFiles: string[];
  changedFiles: string[];
  tests: string[];
  testResults: Record<string, unknown> | null;
  review: Record<string, unknown> | null;
  debateResult: Record<string, unknown> | null;
  fixIterations: number;
  prUrl: string | null;
  finalReport: string | null;
  agentRuns: string[];
  premiumJustification?: string;
  budgetLimitUsd?: number;
  cancelRequested?: boolean;
  events: Array<{ at: string; type: string; message: string; patch?: Record<string, unknown> }>;
  createdAt: string;
  updatedAt: string;
}

const JobSchema = new Schema<IJob>(
  {
    id: { type: String, required: true, unique: true },
    trigger: { type: String, required: true },
    repo: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      required: true,
      enum: ["queued", "running", "completed", "failed", "blocked"],
      default: "queued"
    },
    selectedTask: { type: Schema.Types.Mixed, default: null },
    activeAgent: { type: String, default: null },
    modelUsed: { type: String, default: null },
    estimatedCostUsd: { type: Number, default: 0 },
    lockedFiles: { type: [String], default: [] },
    changedFiles: { type: [String], default: [] },
    tests: { type: [String], default: [] },
    testResults: { type: Schema.Types.Mixed, default: null },
    review: { type: Schema.Types.Mixed, default: null },
    debateResult: { type: Schema.Types.Mixed, default: null },
    fixIterations: { type: Number, default: 0 },
    prUrl: { type: String, default: null },
    finalReport: { type: String, default: null },
    agentRuns: { type: [String], default: [] },
    premiumJustification: { type: String, default: undefined },
    budgetLimitUsd: { type: Number, default: undefined },
    cancelRequested: { type: Boolean, default: false },
    events: {
      type: [
        {
          at: String,
          type: String,
          message: String,
          patch: Schema.Types.Mixed
        }
      ],
      default: []
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Index for frequent queries
JobSchema.index({ status: 1 });
JobSchema.index({ repo: 1 });
JobSchema.index({ createdAt: -1 });

export const JobModel = model<IJob>("Job", JobSchema);
