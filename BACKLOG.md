# BACKLOG

## CURRENT STATE (2026-04-26)

- ✅ Git repository initialized with initial commits
- ✅ Dependencies installed (backend + frontend)
- ✅ Backend configured with dotenv (port 4311)
- ✅ Frontend running (port 5174)
- ✅ Dashboard accessible and displaying correctly
- ✅ Documentation updated (README.md, PROJECT_MEMORY.md)
- ⏳ Ready for TASK-001: MongoDB job store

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

note: Current state (2026-04-26): Git repo initialized, dependencies installed, backend running on port 4311 with dotenv, frontend on port 5174.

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
