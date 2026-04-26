# BACKLOG 03 - MVP 3: ASYNC MULTI-AGENT + MODEL ROUTING

## TODO

### TASK-MVP3-001: Add BullMQ queue adapter
priority: high
type: infrastructure
risk: medium
models: normal
status: TODO
description:
Add a Redis/BullMQ queue implementation while preserving the existing in-memory queue for local MVP development.

acceptance_criteria:
- Queue adapter is selected by environment variable
- In-memory queue remains available
- Failed worker launches mark jobs failed
- Redis connection issues are reported clearly

files:
- apps/backend/src/services/queue.js
- apps/backend/src/services/*
- .env.example
- README.md

### TASK-MVP3-002: Add agent run records
priority: high
type: feature
risk: medium
models: normal
status: TODO
description:
Track each agent invocation with role, model tier, start/end time, cost estimate, status, and result.

acceptance_criteria:
- Agent run records are linked to jobs
- Active agent is derived from agent run state
- Failed agents include error messages
- Dashboard can show agent history

files:
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/frontend/src/main.tsx

### TASK-MVP3-003: Implement file lock manager
priority: high
type: feature
risk: high
models: normal
status: TODO
description:
Add file-level locks so two writer agents cannot modify the same file concurrently.

acceptance_criteria:
- Locks include file path, owner agent, job ID, and timestamp
- Conflicting write attempts are serialized or rejected
- Read-only agents do not require write locks
- Stale locks can be released safely

files:
- apps/worker/src/orchestrator/*
- apps/backend/src/domain/*

### TASK-MVP3-004: Implement model routing policy
priority: high
type: feature
risk: medium
models: normal
status: TODO
description:
Route agent tasks to free, normal, or premium model tiers using the project policy.

acceptance_criteria:
- Repo scanning uses free/normal tier
- Planning uses normal tier by default
- Premium requires internal justification
- Model tier is stored on each agent run

files:
- apps/worker/src/orchestrator/*
- apps/backend/src/domain/*

### TASK-MVP3-005: Add premium model justification logging
priority: medium
type: audit
risk: low
models: normal
status: TODO
description:
Log why premium model usage is justified before any premium agent run.

acceptance_criteria:
- Premium agent runs require justification text
- Justification appears in job events
- Missing justification blocks premium run

files:
- apps/worker/src/orchestrator/*
- apps/backend/src/domain/*

### TASK-MVP3-006: Add budget controls
priority: medium
type: safety
risk: medium
models: normal
status: TODO
description:
Add per-job and per-repository estimated cost limits.

acceptance_criteria:
- Job stops before exceeding configured budget
- Estimated cost is updated during agent runs
- Dashboard displays estimated cost and budget status

files:
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/frontend/src/main.tsx
- apps/worker/src/orchestrator/*

### TASK-MVP3-007: Add cancellation support
priority: medium
type: feature
risk: medium
models: normal
status: TODO
description:
Allow a running job to be cancelled from the dashboard or API.

acceptance_criteria:
- Backend exposes cancel endpoint
- Worker receives cancellation signal
- Job status becomes cancelled or blocked
- No commit or PR occurs after cancellation

files:
- apps/backend/src/server.js
- apps/backend/src/services/*
- apps/frontend/src/main.tsx
- apps/worker/src/orchestrator/*

### TASK-MVP3-008: Add Claude Management Agents option
priority: medium
type: orchestration
risk: medium
models: premium
status: TODO
description:
Add an optional provider adapter that lets the orchestrator delegate planner, reviewer, debate, fixer, or management-supervisor roles to Claude Management Agents when enabled by repository policy.

acceptance_criteria:
- Claude Management Agents are disabled by default
- Repository policy can allow or deny Claude Management Agents per agent role
- Model routing can select Claude Management Agents only for approved roles
- Agent run records show when Claude Management Agents are used
- Cost estimate and premium justification are recorded before use
- Fallback to the default model provider is explicit when Claude Management Agents are unavailable
- Analyse https://platform.claude.com/docs/en/api/beta/skills/create
    - Must create all skills by POST files skill.md !
    
files:
- apps/worker/src/orchestrator/*
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/frontend/src/main.tsx
- docs/model-routing.md
