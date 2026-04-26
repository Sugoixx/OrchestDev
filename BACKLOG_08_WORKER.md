# BACKLOG 08 - WORKER

## TODO

### TASK-WRK-001: Convert linear worker to LangGraph graph
priority: high
type: worker
risk: high
models: premium
status: TODO
description:
Convert the current linear Python worker into a real LangGraph graph with explicit nodes and transitions.

acceptance_criteria:
- Graph state matches `OrchestratorState`
- Each agent role maps to a graph node
- Failure paths transition to blocked or failed status
- Unit tests cover graph route decisions

files:
- apps/worker/src/orchestrator/*
- apps/worker/pyproject.toml
- apps/worker/tests/*

### TASK-WRK-002: Add typed state transitions
priority: high
type: worker
risk: medium
models: normal
status: TODO
description:
Define explicit state transition helpers for job status, selected task, locks, tests, review, and PR data.

acceptance_criteria:
- State mutation is centralized
- Invalid transitions are easy to detect
- Worker events are generated from state changes

files:
- apps/worker/src/orchestrator/state.py
- apps/worker/src/orchestrator/*

### TASK-WRK-003: Implement Repository Scanner Agent node
priority: medium
type: worker
risk: low
models: normal
status: TODO
description:
Promote repository scanning into a dedicated agent node with structured output.

acceptance_criteria:
- Scanner detects framework, language, package manager, and likely commands
- Scanner output is stored in state
- Scanner is read-only

files:
- apps/worker/src/orchestrator/scanner.py
- apps/worker/src/orchestrator/*

### TASK-WRK-004: Implement Backlog Parser Agent node
priority: medium
type: worker
risk: low
models: normal
status: TODO
description:
Promote backlog parsing into a dedicated agent node that supports `BACKLOG.md` and split `BACKLOG_*.md` files.

acceptance_criteria:
- Parser can read selected backlog file
- Parser can discover split backlog files
- Parser ignores vague tasks

files:
- apps/worker/src/orchestrator/backlog.py
- apps/worker/src/orchestrator/*
- apps/worker/tests/*

### TASK-WRK-005: Implement Planner Agent node
priority: medium
type: worker
risk: medium
models: normal
status: TODO
description:
Select one safe task and create an execution plan with impacted files, validation strategy, rollback strategy, and dispatch plan.

acceptance_criteria:
- Planner avoids blocked tasks
- Planner avoids vague tasks
- Planner emits execution plan

files:
- apps/worker/src/orchestrator/planner.py
- apps/worker/src/orchestrator/*

### TASK-WRK-006: Implement Git Agent node
priority: high
type: worker
risk: high
models: premium
status: TODO
description:
Implement Git operations as a dedicated node responsible for status, branch, stage, commit, push, and PR preparation.

acceptance_criteria:
- Git Agent refuses dirty repo
- Git Agent never commits on main
- Git Agent stages only approved files
- Git Agent reports clear failures

files:
- apps/worker/src/orchestrator/*

### TASK-WRK-007: Add dry-run mode
priority: high
type: worker
risk: low
models: normal
status: TODO
description:
Add dry-run mode that plans and validates without writing files, committing, pushing, or opening PRs.

acceptance_criteria:
- Dry-run mode is configurable
- Dashboard marks jobs as dry-run
- No filesystem writes happen in dry-run except logs/artifacts

files:
- apps/worker/src/orchestrator/*
- apps/backend/src/services/worker-runner.js

### TASK-WRK-008: Add local-only mode
priority: medium
type: worker
risk: medium
models: normal
status: TODO
description:
Add local-only mode that can modify files and run tests but does not push or open PRs.

acceptance_criteria:
- Local-only mode is explicit
- Commit/PR stages are skipped
- Final report explains that no PR was created

files:
- apps/worker/src/orchestrator/*
