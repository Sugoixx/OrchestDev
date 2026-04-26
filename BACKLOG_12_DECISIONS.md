# BACKLOG 12 - DECISIONS REQUIRING HUMAN CONFIRMATION

## NEEDS_HUMAN_CLARIFICATION

### TASK-DEC-001: Choose backend framework direction
priority: medium
type: decision
risk: medium
models: normal
status: NEEDS_HUMAN_CLARIFICATION
description:
Decide whether the backend should stay on native Node HTTP for minimal dependencies or move to Fastify/Express for routing, validation, and middleware.

acceptance_criteria:
- Decision is recorded
- Rationale is documented
- Follow-up implementation task is created if migration is chosen

files:
- apps/backend/*
- README.md

### TASK-DEC-002: Choose worker execution model
priority: high
type: decision
risk: high
models: normal
status: NEEDS_HUMAN_CLARIFICATION
description:
Decide whether the LangGraph worker should run as a child process per job or as a long-lived worker service consuming queue jobs.

acceptance_criteria:
- Decision is recorded
- Operational tradeoffs are documented
- Queue integration plan matches the decision

files:
- apps/backend/src/services/worker-runner.js
- apps/worker/*
- docs/*

### TASK-DEC-003: Choose GitHub authentication strategy
priority: high
type: decision
risk: high
models: premium
status: NEEDS_HUMAN_CLARIFICATION
description:
Choose between GitHub App installation tokens, fine-grained PATs, or another auth flow for branch push and PR creation.

acceptance_criteria:
- Required permissions are documented
- Secret storage approach is documented
- Implementation task is updated with chosen strategy

files:
- docs/github-auth.md
- apps/worker/src/orchestrator/*
- apps/backend/src/services/*

### TASK-DEC-004: Choose MongoDB access layer
priority: medium
type: decision
risk: medium
models: normal
status: NEEDS_HUMAN_CLARIFICATION
description:
Choose whether MongoDB access should use Mongoose or the native MongoDB driver.

acceptance_criteria:
- Decision is recorded
- Schema/migration approach is documented
- Backend store task references the chosen driver

files:
- apps/backend/src/services/*
- docs/*

### TASK-DEC-005: Choose local Redis requirement
priority: medium
type: decision
risk: low
models: normal
status: NEEDS_HUMAN_CLARIFICATION
description:
Decide whether Redis/BullMQ is required in local development or only in production.

acceptance_criteria:
- Local development path is clear
- README setup instructions match the decision
- Queue adapter fallback policy is documented

files:
- README.md
- .env.example
- apps/backend/src/services/*

### TASK-DEC-006: Choose model providers and tiers
priority: high
type: decision
risk: high
models: premium
status: NEEDS_HUMAN_CLARIFICATION
description:
Map actual provider/model names to free, normal, and premium tiers.

acceptance_criteria:
- Each tier has one or more allowed models
- Premium use policy is confirmed
- Cost estimation inputs are known

files:
- docs/model-routing.md
- apps/worker/src/orchestrator/*

### TASK-DEC-007: Choose PR policy for validation failures
priority: high
type: decision
risk: high
models: normal
status: NEEDS_HUMAN_CLARIFICATION
description:
Decide whether failed validation should create no PR, a draft PR, or an issue/comment.

acceptance_criteria:
- Default behavior is documented
- Worker behavior matches policy
- Dashboard displays policy outcome clearly

files:
- apps/worker/src/orchestrator/*
- apps/frontend/src/*
- README.md

### TASK-DEC-008: Choose draft PR default
priority: medium
type: decision
risk: medium
models: normal
status: NEEDS_HUMAN_CLARIFICATION
description:
Decide whether automatically opened PRs should be drafts by default.

acceptance_criteria:
- Default PR state is documented
- GitHub PR creation task uses the decision
- Repo-level override is considered

files:
- apps/worker/src/orchestrator/*
- docs/github-auth.md

### TASK-DEC-009: Decide Claude Management Agents usage policy
priority: high
type: decision
risk: high
models: premium
status: NEEDS_HUMAN_CLARIFICATION
description:
Decide whether Claude Management Agents are allowed in this orchestrator, which roles they can perform, and whether they are used only as supervisors/reviewers or also as planners/fixers.

acceptance_criteria:
- Allowed roles are listed, such as planner, reviewer, debate challenger, debate defender, fixer, or supervisor
- Default behavior is documented as disabled or enabled per repository
- Cost and premium usage policy is documented
- Data sent to Claude Management Agents is scoped and audited
- Follow-up implementation task references the chosen policy

files:
- docs/model-routing.md
- apps/worker/src/orchestrator/*
- apps/backend/src/domain/*
- CLAUDE.md
