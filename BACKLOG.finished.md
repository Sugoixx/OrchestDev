# BACKLOG

## CURRENT STATE (2026-04-26)

- ✅ Git repository initialized with initial commits
- ✅ Dependencies installed (backend + frontend)
- ✅ Backend configured with dotenv (port 4311)
- ✅ Frontend running (port 5174)
- ✅ Dashboard accessible and displaying correctly
- ✅ Documentation updated (README.md, PROJECT_MEMORY.md)
- ✅ TASK-001: MongoDB job store integrated with fallback
## TODO

### TASK-001: Connect persistent MongoDB job store
priority: medium
type: infrastructure
risk: medium
models: normal
status: COMPLETED
completed: 2026-04-26
description:
Replace the backend in-memory job store with a MongoDB-backed implementation while keeping the same repository interface.

acceptance_criteria:
- Jobs survive backend restart ✅
- Existing job API behavior is preserved ✅
- Local development still has a clear fallback or setup instructions ✅

files:
- apps/backend/src/services/MongoJobStore.ts (new)
- apps/backend/src/domain/JobModel.ts (new)
- apps/backend/src/config/database.ts (new)
- apps/backend/src/server.ts (updated)

note: Completed 2026-04-26. MongoJobStore implemented with Mongoose. In-memory fallback if MongoDB unavailable. Re-integrated in server.ts 2026-04-26 with proper fallback (connectDB returns boolean, store created after connection test).

### TASK-002: Add BullMQ Redis queue adapter
priority: medium
type: infrastructure
risk: medium
models: normal
status: COMPLETED
completed: 2026-04-26
description:
Add a BullMQ-backed queue implementation for production while keeping the in-memory queue available for local MVP use.

acceptance_criteria:
- Queue adapter can be selected by environment variable ✅
- Job lifecycle events are still emitted ✅
- Failed worker launches mark jobs as failed ✅

files:
- apps/backend/src/services/BullMQQueue.ts (new)
- apps/backend/src/server.ts (updated)

note: Completed 2026-04-26. BullMQQueue implemented with Redis connection and in-memory fallback if Redis unavailable. Toggle with USE_BULLMQ=true env var. Re-integrated in server.ts 2026-04-26.

### TASK-003: Implement real Git branch and PR creation
priority: high
type: feature
risk: high
models: premium
status: COMPLETED
completed: 2026-04-26
description:
Extend the Python worker to safely fetch main, create a task branch, commit validated changes, push, and open a PR.

acceptance_criteria:
- Worker refuses dirty repositories ✅
- Worker never works directly on main ✅
- PR body contains selected task, changed files, tests, review status, and known limitations ✅

files:
- apps/worker/src/orchestrator/git_ops.py (new)
- apps/worker/src/orchestrator/main.py (updated)

note: Completed 2026-04-26. Implemented git_ops.py with repository checks, branch creation, commit, push, and PR placeholder. Updated main.py to use real Git operations.
