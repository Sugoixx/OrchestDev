# BACKLOG 01 - MVP 1: WEBHOOK + BACKLOG + ONE TASK + PR

## TODO

### TASK-MVP1-001: Add repository configuration model
priority: high
type: feature
risk: medium
models: normal
status: DONE
description:
Add a repository configuration record containing repo URL, local checkout path, default branch, GitHub auth reference, and enabled triggers.

acceptance_criteria:
- Backend can store and list configured repositories
- Manual job creation can target a configured repository
- Repo config does not store plaintext secrets

files:
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/backend/src/server.js

### TASK-MVP1-002: Persist GitHub webhook deliveries
priority: high
type: feature
risk: medium
models: normal
status: TODO
description:
Store raw GitHub webhook metadata for audit and debugging.

acceptance_criteria:
- GitHub delivery ID is stored
- Event type and repository are stored
- Duplicate delivery IDs are handled idempotently
- Payload storage avoids leaking secrets

files:
- apps/backend/src/services/github-webhook.js
- apps/backend/src/services/*
- apps/backend/src/server.js

### TASK-MVP1-003: Add backlog update trigger detection
priority: high
type: feature
risk: low
models: normal
status: TODO
description:
Detect whether a GitHub push touches `BACKLOG.md` or any `BACKLOG_*.md` file and use that to create a backlog-update job.

acceptance_criteria:
- Push touching `BACKLOG.md` creates backlog update trigger
- Push touching `BACKLOG_01_MVP1.md` creates backlog update trigger
- Push not touching backlog files can be ignored or classified separately

files:
- apps/backend/src/services/github-webhook.js
- apps/backend/src/server.js

### TASK-MVP1-004: Pass repo job payload to worker
priority: high
type: feature
risk: medium
models: normal
status: TODO
description:
Pass repository path, trigger, base branch, selected backlog file, and job ID from backend to Python worker.

acceptance_criteria:
- Worker receives repo path from job payload
- Worker receives base branch from repo config
- Worker events include job context
- Missing repo path fails clearly

files:
- apps/backend/src/services/worker-runner.js
- apps/worker/src/orchestrator/main.py
- apps/worker/src/orchestrator/state.py

### TASK-MVP1-005: Implement safe Git sync
priority: high
type: feature
risk: high
models: premium
status: TODO
description:
Implement worker logic to fetch the target repository, checkout the base branch, pull latest, and stop if the repository is dirty.

acceptance_criteria:
- Worker never works directly on a dirty checkout
- Worker checks out configured base branch before branching
- Git failures are reported as job failures
- No destructive Git commands are used

files:
- apps/worker/src/orchestrator/*

### TASK-MVP1-006: Generate safe task branch names
priority: high
type: feature
risk: medium
models: normal
status: TODO
description:
Generate branch names using `feature/backlog-task-short-name` with sanitization for task titles.

acceptance_criteria:
- Branch names are lowercase and URL-safe
- Branch names include task ID when available
- Long names are truncated safely
- Tests cover branch name generation

files:
- apps/worker/src/orchestrator/*
- apps/worker/tests/*

### TASK-MVP1-007: Implement Code Context Agent retrieval
priority: high
type: feature
risk: medium
models: normal
status: TODO
description:
Retrieve only files relevant to the selected task based on declared backlog file globs and repository scanning.

acceptance_criteria:
- Worker expands declared file globs safely
- Worker avoids loading the entire repository by default
- Missing files are reported without crashing unless required

files:
- apps/worker/src/orchestrator/*

### TASK-MVP1-008: Implement first real Coder Agent path
priority: high
type: feature
risk: high
models: premium
status: TODO
description:
Add a first real coding execution path that can modify files for a selected low-risk task while respecting file locks and scope.

acceptance_criteria:
- Coder modifies only locked or explicitly approved files
- Coder produces changed file list
- Coder emits implementation summary
- Placeholder implementations are not accepted

files:
- apps/worker/src/orchestrator/*

### TASK-MVP1-009: Implement Git commit and push
priority: high
type: feature
risk: high
models: premium
status: TODO
description:
Stage only relevant changed files, create a conventional commit, and push the task branch.

acceptance_criteria:
- Empty diffs do not commit
- Only relevant files are staged
- Commit message follows required format
- Push failures are reported clearly

files:
- apps/worker/src/orchestrator/*

### TASK-MVP1-010: Open GitHub pull request
priority: high
type: feature
risk: high
models: premium
status: TODO
description:
Open a GitHub PR for the pushed branch with task reference, changed files, tests, review status, known limitations, and reviewer notes.

acceptance_criteria:
- PR URL is stored on the job
- PR body includes selected task
- PR body includes tests run
- PR is not opened if validation is blocked

files:
- apps/worker/src/orchestrator/*
- apps/backend/src/services/*

### TASK-MVP1-011: Emit final required job report
priority: medium
type: feature
risk: low
models: normal
status: TODO
description:
Make the worker emit the final status block required by the orchestrator spec.

acceptance_criteria:
- Final report includes status, task, branch, changed files, tests, review, commit, PR, and notes
- Backend stores final report
- Dashboard can display final report

files:
- apps/worker/src/orchestrator/main.py
- apps/backend/src/domain/*
- apps/frontend/src/main.tsx
