# BACKLOG 09 - FRONTEND

## TODO

### TASK-FE-001: Add TypeScript configuration
priority: high
type: frontend
risk: low
models: normal
status: TODO
description:
Add TypeScript configuration for the frontend app.

acceptance_criteria:
- `tsconfig.json` exists
- TypeScript strictness is reasonable for MVP
- Frontend build uses the config

files:
- apps/frontend/tsconfig.json
- apps/frontend/package.json

### TASK-FE-002: Add Vite configuration
priority: high
type: frontend
risk: low
models: normal
status: TODO
description:
Add explicit Vite config for React and environment variables.

acceptance_criteria:
- `vite.config.ts` exists
- React plugin is configured
- API base environment variable is documented

files:
- apps/frontend/vite.config.ts
- apps/frontend/package.json
- .env.example

### TASK-FE-003: Extract reusable UI components
priority: medium
type: frontend
risk: low
models: normal
status: TODO
description:
Split the dashboard into reusable components for layout, job list, job detail, cards, timelines, and lists.

acceptance_criteria:
- `main.tsx` is smaller and mostly composition
- Components have clear props
- Visual behavior is unchanged

files:
- apps/frontend/src/*

### TASK-FE-004: Persist selected job
priority: medium
type: frontend
risk: low
models: normal
status: TODO
description:
Persist the selected job ID across reloads using URL state or local storage.

acceptance_criteria:
- Refresh preserves selected job when it still exists
- Missing selected job falls back to latest job
- No crashes on empty job list

files:
- apps/frontend/src/*

### TASK-FE-005: Add SSE reconnect and backfill handling
priority: medium
type: frontend
risk: medium
models: normal
status: TODO
description:
Handle SSE disconnects by reconnecting and reloading recent jobs.

acceptance_criteria:
- UI shows disconnected state
- Reconnect triggers job refresh
- Duplicate events do not duplicate jobs

files:
- apps/frontend/src/*

### TASK-FE-006: Add dashboard filters
priority: low
type: frontend
risk: low
models: normal
status: TODO
description:
Allow filtering jobs by repo, status, trigger, and date.

acceptance_criteria:
- Filters are visible
- Filtering does not mutate job data
- Empty filtered state is clear

files:
- apps/frontend/src/*

### TASK-FE-007: Accessibility pass
priority: medium
type: frontend
risk: low
models: normal
status: TODO
description:
Improve keyboard navigation, focus states, labels, and color contrast.

acceptance_criteria:
- Buttons have visible focus states
- Interactive controls have labels
- Contrast is acceptable
- Basic keyboard navigation works

files:
- apps/frontend/src/*
