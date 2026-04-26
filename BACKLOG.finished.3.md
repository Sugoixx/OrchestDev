# BACKLOG 00 - FOUNDATION

## TODO

### TASK-FND-001: Initialize or connect Git repository
priority: high
type: infrastructure
risk: medium
models: free
status: COMPLETED
description:
Initialize this workspace as a Git repository or connect it to the intended remote repository so branches, commits, and PRs can exist.

acceptance_criteria:
- `git status` works in the workspace
- Default branch is confirmed
- Remote origin is configured if this project should push to GitHub
- Existing scaffold files are preserved

files:
- .

completed: 2026-04-26
note: Git repo initialized with initial commits. Dependencies installed.

### TASK-FND-002: Confirm base branch configuration
priority: high
type: configuration
risk: low
models: free
status: COMPLETED
completed: 2026-04-26
description:
Confirm whether the default base branch is `main` or another branch and expose it through environment configuration.

acceptance_criteria:
- Base branch can be configured via environment variable ✅
- Worker state uses the configured base branch ✅
- Documentation mentions the default branch assumption ✅

files:
- .env.example
- README.md
- apps/worker/src/orchestrator/state.py
- apps/worker/src/orchestrator/main.py (updated to use BASE_BRANCH env var)

note: Completed 2026-04-26. Base branch configurable via BASE_BRANCH env var (default: main). Worker uses it for fetch/checkout.

### TASK-FND-003: Add real environment configuration
priority: high
type: configuration
risk: low
models: normal
status: COMPLETED
description:
Expand environment configuration for backend, worker, GitHub, MongoDB, Redis, and dashboard API URL.

acceptance_criteria:
- `.env.example` lists all required variables
- README explains local setup
- Missing required production config fails clearly

files:
- .env.example
- README.md
- apps/backend/src/server.js
- apps/backend/src/services/*

completed: 2026-04-26
note: .env created with ports (4311 backend, 5174 frontend), dotenv configured in backend, README updated.

### TASK-FND-004: Add CI workflow
priority: medium
type: infrastructure
risk: low
models: normal
status: COMPLETED
completed: 2026-04-26
description:
Add a basic CI workflow that runs backend syntax checks, Python worker tests, and frontend build once dependencies are installed.

acceptance_criteria:
- CI runs on push/PR to master ✅
- Worker unit tests are executed ✅
- Backend TypeScript checks are executed ✅
- Frontend build is executed ✅

files:
- .github/workflows/ci.yml (new)
- package.json (updated with ci:backend, ci:frontend, build:frontend)

note: Completed 2026-04-26. Added ci.yml with backend TS check, worker pytest, frontend build.
- apps/worker/pyproject.toml

### TASK-FND-005: Define deployment topology
priority: medium
type: documentation
risk: low
models: free
status: COMPLETED
completed: 2026-04-26
description:
Document where backend, frontend, worker, MongoDB, and Redis will run in production.

acceptance_criteria:
- Deployment components are listed ✅
- Required ports and services are documented ✅

files:
- README.md
- .github/workflows/deploy.yml (new - adapted from Notaly template)

note: Completed 2026-04-26. Added deploy.yml with SSH deployment, health checks for backend (4311), frontend (5174), MongoDB, Redis.
- Local development remains separate from production assumptions

files:
- README.md
- docs/*
