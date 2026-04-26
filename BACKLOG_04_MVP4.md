# BACKLOG 04 - MVP 4: LIVE REACT DASHBOARD

## TODO

### TASK-MVP4-001: Add backend API client module
priority: high
type: frontend
risk: low
models: normal
status: TODO
description:
Move dashboard fetch and SSE logic into a small API client module.

acceptance_criteria:
- `main.tsx` no longer contains raw endpoint strings except through config
- API client handles list jobs, get job, run task, and event subscription
- API errors are surfaced to the UI

files:
- apps/frontend/src/main.tsx
- apps/frontend/src/*

### TASK-MVP4-002: Add job detail route
priority: medium
type: frontend
risk: low
models: normal
status: TODO
description:
Add a stable job detail route so a user can open a specific job directly.

acceptance_criteria:
- URL can reference a job ID
- Refreshing preserves selected job
- Missing job displays a clear message

files:
- apps/frontend/src/*
- apps/frontend/package.json

### TASK-MVP4-003: Add repository list and settings screens
priority: high
type: frontend
risk: medium
models: normal
status: TODO
description:
Add UI for listing configured repositories and editing basic repo settings.

acceptance_criteria:
- User can see configured repos
- User can select repo for manual run
- Repo settings show default branch and enabled triggers

files:
- apps/frontend/src/*
- apps/backend/src/server.js

### TASK-MVP4-004: Add manual run form
priority: high
type: frontend
risk: low
models: normal
status: TODO
description:
Replace the single hardcoded "Run one task" button with a form that selects repo and trigger type.

acceptance_criteria:
- User selects repository
- User can choose manual run reason
- API payload includes selected repo ID

files:
- apps/frontend/src/main.tsx
- apps/frontend/src/*

### TASK-MVP4-005: Show live diff preview
priority: high
type: frontend
risk: medium
models: normal
status: TODO
description:
Render a live diff preview for the current job once the worker emits diff content or changed file patches.

acceptance_criteria:
- Diff preview handles empty diff
- Large diffs are truncated
- Added, removed, and context lines are visually distinct

files:
- apps/frontend/src/*
- apps/backend/src/domain/*

### TASK-MVP4-006: Show validation timeline
priority: medium
type: frontend
risk: low
models: normal
status: TODO
description:
Display test commands, reviewer findings, and fix iterations as a timeline.

acceptance_criteria:
- Tests show command and result
- Reviewer findings show severity
- Fix iteration count is visible

files:
- apps/frontend/src/*

### TASK-MVP4-007: Add failure panel with human action
priority: high
type: frontend
risk: low
models: normal
status: TODO
description:
Show exactly why a job failed or blocked and what human action is needed.

acceptance_criteria:
- Blocked jobs show reason
- Failed jobs show failed stage
- Human action text is visible

files:
- apps/frontend/src/*

### TASK-MVP4-008: Add dashboard authentication plan
priority: medium
type: security
risk: medium
models: normal
status: TODO
description:
If the dashboard is exposed beyond local network, add authentication or document that it must stay private.

acceptance_criteria:
- Deployment docs specify access model
- Dashboard is not accidentally public without warning
- Auth implementation path is documented or implemented

files:
- README.md
- apps/frontend/src/*
- apps/backend/src/server.js
