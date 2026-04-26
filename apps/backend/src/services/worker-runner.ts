import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { JobStatus } from "../domain/job.js";
import { AgentRunService } from "./agent-run.service.js";
import { FileLockService } from "./file-lock.service.js";
import type { IAgentRun } from "../domain/agentRun.js";

type JobStore = {
  get(id: string): Promise<any>;
  addEvent(id: string, event: Record<string, unknown>): Promise<any>;
  update(id: string, patch: Record<string, unknown>): Promise<any>;
};

type EventBus = {
  publish(payload: Record<string, unknown>): void;
};

type WorkerJob = {
  id: string;
  repo?: string;
  trigger?: string;
  payload?: Record<string, unknown>;
};

export class WorkerRunner {
  store: JobStore;
  bus: EventBus;
  agentRunService: AgentRunService;
  fileLockService: FileLockService;
  env: NodeJS.ProcessEnv;
  #currentAgentRunId?: string;
  #currentAgent?: string;
  #fileLocksAcquired = false;

  constructor({
    store,
    bus,
    agentRunService,
    fileLockService,
    env = process.env
  }: {
    store: JobStore;
    bus: EventBus;
    agentRunService: AgentRunService;
    fileLockService: FileLockService;
    env?: NodeJS.ProcessEnv;
  }) {
    this.store = store;
    this.bus = bus;
    this.agentRunService = agentRunService;
    this.fileLockService = fileLockService;
    this.env = env;
  }

  async run(job: WorkerJob): Promise<void> {
    await this.#record(job.id, {
      type: "coding_started",
      message: "Python orchestration worker started.",
      patch: { status: JobStatus.RUNNING, activeAgent: "orchestrator", modelUsed: "normal" }
    });

    // Start orchestrator agent run
    const orchestratorRun = await this.agentRunService.startRun({
      jobId: job.id,
      agentType: "orchestrator",
      modelTier: "normal",
    });
    this.#currentAgentRunId = orchestratorRun.id;
    this.#currentAgent = "orchestrator";

    const command = this.#resolveWorkerCommand();
    const args = (this.env.WORKER_ARGS || "apps/worker/src/orchestrator/main.py").split(" ");
    const payload = job.payload || {};
    const repoWorkdir = payload.repositoryPath || payload.localPath || this.env.REPO_WORKDIR || process.cwd();
    const baseBranch = payload.baseBranch || payload.defaultBranch || this.env.BASE_BRANCH || "main";
    const backlogPath = payload.backlogPath || this.env.BACKLOG_PATH || "BACKLOG.md";
    const githubRepo = payload.githubRepo || payload.repoFullName || this.#repoSlug(job.repo);

    return new Promise<void>((resolve) => {
      const child = spawn(command, args, {
        cwd: process.cwd(),
        env: {
          ...process.env,
          JOB_ID: job.id,
          JOB_PAYLOAD_JSON: JSON.stringify(payload),
          REPO_WORKDIR: String(repoWorkdir),
          BASE_BRANCH: String(baseBranch),
          BACKLOG_PATH: String(backlogPath),
          TRIGGER: job.trigger || "manual",
          GITHUB_REPO: String(githubRepo || ""),
          BACKEND_URL: process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 4311}`
        },
        shell: false
      });

      child.stdout.on("data", (chunk) => {
        for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) {
          this.#handleWorkerLine(job.id, line).catch(() => {});
        }
      });

      child.stderr.on("data", (chunk) => {
        this.#record(job.id, {
          type: "worker_stderr",
          message: chunk.toString().trim()
        }).catch(() => {});
      });

      child.on("close", async (code) => {
        try {
          const latest = await this.store.get(job.id);
          const failed = latest?.status === JobStatus.BLOCKED || latest?.status === JobStatus.FAILED;
          const success = code === 0 && !failed;

          if (this.#currentAgentRunId) {
            await this.agentRunService.completeRun(this.#currentAgentRunId, {
              inputTokens: 0,
              outputTokens: 0,
              costUsd: 0,
              status: failed ? 'failed' : success ? 'success' : 'failed',
              errorMessage: failed ? `Job ended with status ${latest?.status}` : undefined,
            });
          }

          if (failed) {
            await this.#record(job.id, {
              type: "worker_stopped",
              message: `Worker stopped after setting status ${latest?.status}.`
            });
          } else if (success) {
            await this.#record(job.id, {
              type: "job_completed",
              message: "Worker completed without opening a PR in MVP scaffold mode.",
              patch: { status: JobStatus.COMPLETED, activeAgent: null }
            });
          } else {
            await this.#record(job.id, {
              type: "job_failed",
              message: `Worker exited with code ${code}.`,
              patch: { status: JobStatus.FAILED, activeAgent: null }
            });
          }
        } finally {
          if (this.#fileLocksAcquired) {
            await this.fileLockService.releaseLock(job.id).catch(() => {});
          }
          resolve();
        }
      });

      child.on("error", async (error) => {
        await this.#record(job.id, {
          type: "job_failed",
          message: error.message,
          patch: { status: JobStatus.FAILED, activeAgent: null }
        }).catch(() => {});
        if (this.#fileLocksAcquired) {
          await this.fileLockService.releaseLock(job.id).catch(() => {});
        }
        resolve();
      });
    });
  }

  async #handleWorkerLine(jobId: string, line: string) {
    try {
      const event = JSON.parse(line);
      if (event.type === 'task_selected') {
        await this.#onTaskSelected(jobId, event);
      }
      await this.#trackAgentTransition(jobId, event);
      await this.#record(jobId, event);
    } catch {
      await this.#record(jobId, { type: "worker_log", message: line });
    }
  }

  async #onTaskSelected(jobId: string, event: Record<string, unknown>) {
    const lockedFiles: string[] = (event.patch as any)?.lockedFiles || [];
    if (!lockedFiles.length) return;

    try {
      for (const file of lockedFiles) {
        const lock = await this.fileLockService.acquireLock({
          jobId,
          filePath: file,
          agent: "coder",
          reason: `Lock for task files`,
          ttlMinutes: 60,
        });
        if (!lock) {
          throw new Error(`Could not acquire lock for ${file}`);
        }
      }
      this.#fileLocksAcquired = true;
      await this.#record(jobId, {
        type: "locks_acquired",
        message: `Acquired ${lockedFiles.length} file lock(s)`,
        patch: { lockedFiles }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to acquire file locks";
      await this.#record(jobId, {
        type: "job_failed",
        message: msg,
        patch: { status: JobStatus.BLOCKED, activeAgent: null }
      });
    }
  }

  async #trackAgentTransition(jobId: string, event: Record<string, unknown>) {
    const patch = event.patch as Record<string, unknown> | undefined;
    const activeAgent = (patch?.activeAgent || event.activeAgent) as string | undefined;
    if (!activeAgent) return;

    if (activeAgent !== this.#currentAgent) {
      if (this.#currentAgentRunId && this.#currentAgent) {
        await this.agentRunService.completeRun(this.#currentAgentRunId, {
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
          status: 'success',
        }).catch(() => {});
      }

      const modelTier = ((patch?.modelUsed as string) || 'normal') as string;
      const newRun = await this.agentRunService.startRun({
        jobId,
        agentType: activeAgent as any,
        modelTier: modelTier === 'premium' ? 'premium' : modelTier === 'free' ? 'free' : 'normal',
        metadata: { eventType: event.type as string },
      });
      this.#currentAgentRunId = newRun.id;
      this.#currentAgent = activeAgent;

      const job = await this.store.get(jobId);
      if (job && Array.isArray(job.agentRuns)) {
        await this.store.update(jobId, {
          agentRuns: [...job.agentRuns, newRun.id]
        }).catch(() => {});
      }
    }
  }

  async #record(jobId: string, event: Record<string, unknown>) {
    const updated = await this.store.addEvent(jobId, event);
    this.bus.publish({ jobId, event, job: updated });
  }

  #resolveWorkerCommand(): string {
    if (this.env.WORKER_COMMAND) {
      return this.env.WORKER_COMMAND;
    }
    const bundledPython = join(
      this.env.USERPROFILE || "",
      ".cache",
      "codex-runtimes",
      "codex-primary-runtime",
      "dependencies",
      "python",
      "python.exe"
    );
    if (existsSync(bundledPython)) {
      return bundledPython;
    }
    return process.platform === "win32" ? "py" : "python3";
  }

  #repoSlug(repo: unknown): string {
    if (!repo || typeof repo !== "string") {
      return "";
    }
    const match = repo.match(/github\.com[:/](?<owner>[^/]+)\/(?<name>[^/.]+)(?:\.git)?/i);
    if (match?.groups) {
      return `${match.groups.owner}/${match.groups.name}`;
    }
    return repo.includes("/") && !repo.includes("://") ? repo : "";
  }
}
