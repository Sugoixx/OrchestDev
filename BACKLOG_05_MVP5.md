# BACKLOG 05 - MVP 5: CONTROLLED PERMANENT AUTO-RUN

## TODO

### TASK-MVP5-001: Add scheduled scan trigger
priority: medium
type: feature
risk: medium
models: normal
status: TODO
description:
Add a scheduler that scans configured repositories for actionable backlog updates at a configured interval.

acceptance_criteria:
- Scan interval is configurable
- Scheduler can be disabled
- Scheduler creates at most one job per repo per scan

files:
- apps/backend/src/services/*
- apps/backend/src/server.js
- .env.example

### TASK-MVP5-002: Add repo auto-run enable switch
priority: high
type: safety
risk: medium
models: normal
status: TODO
description:
Add a per-repository setting that enables or disables automatic job creation.

acceptance_criteria:
- Auto-run defaults to disabled
- Manual jobs still work when auto-run is disabled
- Dashboard shows auto-run status

files:
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/frontend/src/*

### TASK-MVP5-003: Add rate limits for automation
priority: high
type: safety
risk: medium
models: normal
status: TODO
description:
Limit how many automated jobs can run per repository per hour and per day.

acceptance_criteria:
- Limits are configurable
- Limit hits create an audit event
- Jobs are not created beyond the limit

files:
- apps/backend/src/services/*
- apps/backend/src/domain/*

### TASK-MVP5-004: Add quiet hours policy
priority: medium
type: safety
risk: low
models: normal
status: TODO
description:
Allow repositories to define quiet hours when automatic jobs should not start.

acceptance_criteria:
- Quiet hours use a configured timezone
- Manual jobs can optionally override quiet hours
- Dashboard displays quiet hours status

files:
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/frontend/src/*

### TASK-MVP5-005: Add approval before PR policy
priority: high
type: safety
risk: medium
models: normal
status: TODO
description:
Add an option requiring human approval before pushing a branch or opening a PR.

acceptance_criteria:
- Policy defaults to safe behavior
- Jobs pause awaiting approval
- Approval/resume is recorded in audit log

files:
- apps/backend/src/domain/*
- apps/backend/src/server.js
- apps/frontend/src/*
- apps/worker/src/orchestrator/*

### TASK-MVP5-006: Add global pause switch
priority: high
type: safety
risk: medium
models: normal
status: TODO
description:
Add a global pause control that prevents new automated work and asks running workers to stop safely.

acceptance_criteria:
- New automated jobs are blocked while paused
- Manual jobs show pause warning
- Running jobs receive cancellation or pause signal

files:
- apps/backend/src/services/*
- apps/backend/src/server.js
- apps/frontend/src/*

### TASK-MVP5-007: Add dead-letter queue handling
priority: medium
type: reliability
risk: medium
models: normal
status: TODO
description:
Move repeatedly failing jobs into a dead-letter state for later inspection.

acceptance_criteria:
- Failed jobs retain full context
- Dashboard can list dead-letter jobs
- Retry requires explicit action

files:
- apps/backend/src/services/*
- apps/backend/src/domain/*
- apps/frontend/src/*
