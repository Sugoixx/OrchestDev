# BACKLOG 11 - TESTS

## TODO

### TASK-TST-001: Add backend job lifecycle tests
priority: high
type: test
risk: low
models: normal
status: TODO
description:
Test manual job creation, queueing, worker event ingestion, and final blocked MVP status.

acceptance_criteria:
- Manual job endpoint test exists
- Job status updates are verified
- Event list is verified

files:
- apps/backend/tests/*
- apps/backend/src/*

### TASK-TST-002: Add GitHub signature tests
priority: high
type: test
risk: low
models: normal
status: TODO
description:
Test valid, invalid, and missing GitHub webhook signatures.

acceptance_criteria:
- Valid signature passes
- Invalid signature fails
- Local no-secret behavior is explicit

files:
- apps/backend/tests/*
- apps/backend/src/services/github-webhook.js

### TASK-TST-003: Add backlog trigger detection tests
priority: high
type: test
risk: low
models: normal
status: TODO
description:
Test webhook changed-file parsing for `BACKLOG.md` and `BACKLOG_*.md`.

acceptance_criteria:
- `BACKLOG.md` push triggers backlog update
- `BACKLOG_01_MVP1.md` push triggers backlog update
- Non-backlog push does not trigger backlog update classification

files:
- apps/backend/tests/*
- apps/backend/src/services/github-webhook.js

### TASK-TST-004: Expand worker backlog parser tests
priority: medium
type: test
risk: low
models: normal
status: TODO
description:
Add parser tests for blocked tasks, done tasks, missing criteria, missing files, and split backlog files.

acceptance_criteria:
- Non-TODO tasks are not actionable
- Vague tasks explain why they are not actionable
- File lists and criteria parse correctly

files:
- apps/worker/tests/test_backlog.py
- apps/worker/src/orchestrator/backlog.py

### TASK-TST-005: Add branch name generation tests
priority: high
type: test
risk: low
models: normal
status: TODO
description:
Once branch generation exists, test safe branch names for normal and unsafe titles.

acceptance_criteria:
- Spaces become hyphens
- Special shell characters are removed
- Long names are truncated
- Task ID is included

files:
- apps/worker/tests/*
- apps/worker/src/orchestrator/*

### TASK-TST-006: Add dirty repository detection tests
priority: high
type: test
risk: medium
models: normal
status: TODO
description:
Once Git sync exists, test that dirty repositories block automated work.

acceptance_criteria:
- Clean repository proceeds
- Dirty repository blocks
- Error explains human action needed

files:
- apps/worker/tests/*
- apps/worker/src/orchestrator/*

### TASK-TST-007: Add frontend build validation
priority: high
type: test
risk: low
models: normal
status: TODO
description:
Ensure the frontend can build in CI.

acceptance_criteria:
- `npm --workspace apps/frontend run build` works after install
- Build command is documented
- CI runs build

files:
- apps/frontend/package.json
- apps/frontend/*
- .github/workflows/*

### TASK-TST-008: Add end-to-end smoke test
priority: medium
type: test
risk: medium
models: normal
status: TODO
description:
Add a smoke test that starts the backend, creates a manual job, and verifies blocked MVP status.

acceptance_criteria:
- Test starts backend on test port
- Test posts manual job
- Test waits for worker result
- Test verifies selected task and blocked status

files:
- tests/*
- apps/backend/*
- apps/worker/*
