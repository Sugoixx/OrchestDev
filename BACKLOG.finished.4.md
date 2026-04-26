# BACKLOG 02 - MVP 2: TEST AGENT + REVIEWER + FIX LOOP

## TODO

### TASK-MVP2-001: Detect test commands
priority: high
type: feature
risk: medium
models: normal
status: DONE
description:
Detect available lint, build, and test commands from package manifests and common project files.

acceptance_criteria:
- Node projects detect package manager and test scripts
- Python projects detect unittest, pytest, or pyproject commands where possible
- Detected commands are stored in orchestration state

files:
- apps/worker/src/orchestrator/scanner.py
- apps/worker/src/orchestrator/*
- apps/worker/tests/*

### TASK-MVP2-002: Implement Test Agent
priority: high
type: feature
risk: medium
models: normal
status: DONE
description:
Run detected validation commands with timeouts and capture pass/fail results.

acceptance_criteria:
- Test command, exit code, duration, and summary are captured
- Long-running commands time out
- Failures are reported clearly
- Commands are restricted to an allowlist

files:
- apps/worker/src/orchestrator/*

### TASK-MVP2-003: Implement Reviewer Agent
priority: high
type: feature
risk: high
models: normal
status: DONE
description:
Inspect the actual diff and classify the review decision as `APPROVED`, `NEEDS_FIXES`, or `BLOCKED`.

acceptance_criteria:
- Reviewer reads actual git diff
- Reviewer checks task acceptance criteria
- Reviewer flags scope creep
- Reviewer emits structured findings

files:
- apps/worker/src/orchestrator/*

### TASK-MVP2-004: Add acceptance criteria checker
priority: high
type: feature
risk: medium
models: normal
status: DONE
description:
Compare the implementation against the selected task's acceptance criteria and include results in review output.

acceptance_criteria:
- Each acceptance criterion has pass/fail/unknown status
- Unknown criteria require reviewer attention
- Failed criteria block commit or PR

files:
- apps/worker/src/orchestrator/*

### TASK-MVP2-005: Implement Fixer Agent loop
priority: high
type: feature
risk: high
models: normal
status: DONE
description:
Apply minimal fixes based only on reviewer findings or test failures, then rerun validation up to three times.

acceptance_criteria:
- Fix loop stops after `max_fix_iterations`
- Fixer does not expand task scope
- Fix iteration count is stored and displayed
- Persistent failure blocks PR creation

files:
- apps/worker/src/orchestrator/*
- apps/frontend/src/main.tsx

### TASK-MVP2-006: Run Reviewer and Test Agent in parallel
priority: medium
type: orchestration
risk: medium
models: normal
status: DONE
description:
After implementation, run review and tests concurrently when they do not share write locks.

acceptance_criteria:
- Reviewer is read-only
- Test Agent is read-only except test artifacts
- Orchestrator waits for both results
- Any failure routes to Fixer Agent

files:
- apps/worker/src/orchestrator/*

### TASK-MVP2-007: Store validation results on backend job
priority: medium
type: feature
risk: low
models: normal
status: DONE
description:
Persist test and review summaries on the job so the dashboard can display them after reload.

acceptance_criteria:
- Job stores test results
- Job stores review result
- SSE updates include latest validation status
- Dashboard renders stored results

files:
- apps/backend/src/domain/job.js
- apps/backend/src/services/job-store.js
- apps/frontend/src/main.tsx

### TASK-MVP2-008: Add pre-PR LLM debate gate
priority: high
type: review
risk: high
models: premium
status: DONE
description:
Before any branch is pushed or PR is opened, run a structured LLM debate between at least two independent reviewer agents. One agent defends that the implementation satisfies the selected task, while another challenges scope, missing acceptance criteria, regressions, unsafe Git behavior, fake/mocked success, and missing tests. The orchestrator then produces a final decision: `APPROVED`, `NEEDS_FIXES`, or `BLOCKED`.

acceptance_criteria:
- Debate runs after implementation and tests, before push and PR creation
- Challenger agent reviews actual diff, test output, selected task, changed files, and known limitations
- Defender agent must cite concrete evidence from diff, tests, and acceptance criteria
- Orchestrator records both arguments and final decision on the job
- `NEEDS_FIXES` routes to Fixer Agent without opening PR
- `BLOCKED` stops the job and explains human action needed
- PR creation is allowed only after final debate decision is `APPROVED`

files:
- apps/worker/src/orchestrator/*
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/frontend/src/main.tsx
