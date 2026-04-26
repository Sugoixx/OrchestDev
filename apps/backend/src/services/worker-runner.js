import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { JobStatus } from "../domain/job.js";

export class WorkerRunner {
  constructor({ store, bus, env = process.env }) {
    this.store = store;
    this.bus = bus;
    this.env = env;
  }

  async run(job) {
    await this.#record(job.id, {
      type: "coding_started",
      message: "Python orchestration worker started.",
      patch: { status: JobStatus.RUNNING, activeAgent: "orchestrator", modelUsed: "normal" }
    });

    const command = this.#resolveWorkerCommand();
    const args = (this.env.WORKER_ARGS || "apps/worker/src/orchestrator/main.py").split(" ");

    return new Promise((resolve) => {
      const child = spawn(command, args, {
        cwd: process.cwd(),
        env: {
          ...process.env,
          JOB_ID: job.id,
          REPO_WORKDIR: this.env.REPO_WORKDIR || process.cwd(),
          BACKLOG_PATH: this.env.BACKLOG_PATH || "BACKLOG.md"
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

  async #handleWorkerLine(jobId, line) {
    try {
      const event = JSON.parse(line);
      await this.#record(jobId, event);
    } catch {
      await this.#record(jobId, { type: "worker_log", message: line });
    }
  }

  async #record(jobId, event) {
    const updated = await this.store.addEvent(jobId, event);
    this.bus.publish({ jobId, event, job: updated });
  }

  #resolveWorkerCommand() {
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
}
