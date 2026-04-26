import crypto from "node:crypto";

export const JobStatus = Object.freeze({
  QUEUED: "queued",
  RUNNING: "running",
  COMPLETED: "completed",
  FAILED: "failed",
  BLOCKED: "blocked"
});

export function createJob({
  trigger,
  repo,
  payload = {}
}: {
  trigger: string;
  repo: string;
  payload?: Record<string, unknown>;
}) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    trigger,
    repo,
    payload,
    status: JobStatus.QUEUED,
    selectedTask: null,
    activeAgent: null,
    modelUsed: null,
    estimatedCostUsd: 0,
    lockedFiles: [],
    changedFiles: [],
    tests: [],
    testResults: null,
    review: null,
    debateResult: null,
    fixIterations: 0,
    prUrl: null,
    finalReport: null,
    agentRuns: [],
    premiumJustification: payload.premiumJustification as string | undefined,
    budgetLimitUsd: typeof payload.budgetLimitUsd === 'number' ? payload.budgetLimitUsd : undefined,
    cancelRequested: false,
    events: [
      {
        at: now,
        type: "job_started",
        message: `Processing started for repository ${repo || "unknown"}.`
      }
    ],
    createdAt: now,
    updatedAt: now
  };
}

export function appendJobEvent(job: any, event: any) {
  const nextEvent = {
    at: new Date().toISOString(),
    ...event
  };

  return {
    ...job,
    ...event.patch,
    events: [...job.events, nextEvent],
    updatedAt: nextEvent.at
  };
}
