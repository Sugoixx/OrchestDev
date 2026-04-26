import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { JobStatus } from "../domain/job.js";

type JobStore = {
  get(id: string): Promise<any>;
  addEvent(id: string, event: Record<string, unknown>): Promise<any>;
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
  env: NodeJS.ProcessEnv;

  constructor({ store, bus, env = process.env }: { store: JobStore; bus: EventBus; env?: NodeJS.ProcessEnv }) {
    this.store = store;
    this.bus = bus;
    this.env = env;
  }

  async run(job: WorkerJob): Promise<void> {
    await this.#record(job.id, {
      type: "coding_started",
      message: "Python orchestration worker started.",
      patch: { status: JobStatus.RUNNING, activeAgent: "orchestrator", modelUsed: "normal" }
    });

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
          GITHUB_REPO: String(githubRepo || "")
        },
        shell: false
      });

      child.stdout.on("data", (chunk) => {
        for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) {
          this.#handleWorkerLine(job.id, line);
        }
      });

      child.stderr.on("data", (chunk) => {
        this.#record(job.id, {
          type: "worker_stderr",
          message: chunk.toString().trim()
        });
      });

      child.on("close", async (code) => {
        const latest = await this.store.get(job.id);
        if (latest?.status === JobStatus.BLOCKED || latest?.status === JobStatus.FAILED) {
          await this.#record(job.id, {
            type: "worker_stopped",
            message: `Worker stopped after setting status ${latest.status}.`
          });
        } else if (code === 0) {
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
        resolve();
      });

      child.on("error", async (error) => {
        await this.#record(job.id, {
          type: "job_failed",
          message: error.message,
          patch: { status: JobStatus.FAILED, activeAgent: null }
        });
        resolve();
      });
    });
  }

  async #handleWorkerLine(jobId: string, line: string) {
    try {
      const event = JSON.parse(line);
      await this.#record(jobId, event);
    } catch {
      await this.#record(jobId, { type: "worker_log", message: line });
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
