# BACKLOG

## TODO

### TASK-001: Connect persistent MongoDB job store
priority: medium
type: infrastructure
risk: medium
models: normal
status: TODO
description:
Replace the backend in-memory job store with a MongoDB-backed implementation while keeping the same repository interface.

acceptance_criteria:
- Jobs survive backend restart
- Existing job API behavior is preserved
- Local development still has a clear fallback or setup instructions

files:
- apps/backend/src/services/*
- apps/backend/src/server.js

### TASK-002: Add BullMQ Redis queue adapter
priority: medium
type: infrastructure
risk: medium
models: normal
status: TODO
description:
Add a BullMQ-backed queue implementation for production while keeping the in-memory queue available for local MVP use.

acceptance_criteria:
- Queue adapter can be selected by environment variable
- Job lifecycle events are still emitted
- Failed worker launches mark jobs as failed

files:
- apps/backend/src/services/*

### TASK-003: Implement real Git branch and PR creation
priority: high
type: feature
risk: high
models: premium
status: TODO
description:
Extend the Python worker to safely fetch main, create a task branch, commit validated changes, push, and open a PR.

acceptance_criteria:
- Worker refuses dirty repositories
- Worker never works directly on main
- PR body contains selected task, changed files, tests, review status, and known limitations

files:
- apps/worker/src/orchestrator/*
