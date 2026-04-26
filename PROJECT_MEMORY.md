# PROJECT MEMORY

Last updated: 2026-04-26

## Current State (2026-04-26)

The project is now a working MVP with:

- **Git repository** initialized with multiple commits
- **Backend**: Node.js + TypeScript (ESM) with MongoDB job store (Mongoose) + in-memory fallback
- **Frontend**: React 19 + TypeScript + Vite 7, dashboard accessible on port 5174
- **Worker**: Python 3.11+ + LangGraph skeleton
- **Documentation**: Comprehensive CLAUDE.md, condensed CLAUDE.postMVP.md, .github/instructions/ (server, client, mobile)
- **Task TASK-001 COMPLETED**: Persistent MongoDB job store implemented

## Recent Changes (2026-04-26)

1. **Git setup**: Initialized repo, installed dependencies, configured dotenv
2. **TypeScript conversion**: Backend converted from JS to TS (strict mode)
3. **MongoDB integration**: Created JobModel (Mongoose), MongoJobStore with in-memory fallback
4. **BullMQ integration**: Created BullMQQueue with Redis connection and in-memory fallback, toggle via USE_BULLMQ env var
5. **Git operations in worker**: Implemented git_ops.py with repo checks, branch creation, commit, push, PR placeholder
6. **Worker update**: Updated main.py to use real Git operations (fetch, checkout, commit, push, PR)
7. **Documentation overhaul**: Rewrote CLAUDE.md (modular structure, patterns, workflows), created CLAUDE.postMVP.md (condensed), added .github/instructions/ (auto-loaded by applyTo pattern)
8. **Server cleanup**: Replaced bloated server.ts with minimal version for this project, integrated MongoJobStore + BullMQQueue

## Important Files

- `README.md`: local development notes and endpoint overview.
- `BACKLOG.md`: structured backlog for orchestrator tasks.
- `apps/backend/src/server.js`: backend HTTP API.
- `apps/backend/src/services/worker-runner.js`: launches the Python worker and records lifecycle events.
- `apps/worker/src/orchestrator/main.py`: worker entrypoint.
- `apps/worker/src/orchestrator/state.py`: shared orchestration state object.
- `apps/worker/src/orchestrator/backlog.py`: backlog parser and task selector.
- `apps/frontend/src/main.tsx`: dashboard UI.
- `apps/frontend/src/styles.css`: dashboard styling.

## Validation Already Run

These checks passed:

- `node --check apps/backend/src/server.js`
- `node --check apps/backend/src/domain/job.js`
- `node --check apps/backend/src/services/github-webhook.js`
- `node --check apps/backend/src/services/queue.js`
- `node --check apps/backend/src/services/worker-runner.js`
- `python -m unittest discover apps/worker/tests` using the bundled Codex Python runtime

Manual worker smoke run:

- Detected 3 backlog tasks.
- Selected `TASK-001: Connect persistent MongoDB job store`.
- Correctly stopped in `blocked` mode before autonomous edits or PR creation.

## Environment Notes

System `python` was not available in PATH.

System `py` existed but failed with Windows Store alias permission error.

Working Python path used successfully:

```txt
C:\Users\julie\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe
```

Working Node path used successfully:

```txt
C:\Users\julie\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe
```

The backend worker runner now tries to use the bundled Codex Python runtime automatically before falling back to `py` or `python3`.

## Known Limitations

- No Git branch, commit, push, or PR was created because this folder is not currently a Git repository.
- Backend persistence is in-memory only.
- Queue is in-memory only.
- Python worker does not yet perform real code edits.
- Test agent and reviewer agent are placeholders in the plan, not implemented as separate autonomous agents.
- Dashboard depends on backend being available at `http://localhost:4310` by default.

## Recommended Next Steps

1. Initialize or connect this folder to the intended GitHub repository.
2. Install frontend/backend dependencies with `npm install`.
3. Run backend with `npm run dev:backend`.
4. Run frontend with `npm run dev:frontend`.
5. Implement `TASK-001` from `BACKLOG.md`: persistent MongoDB job store.
6. Implement `TASK-002`: BullMQ Redis queue adapter.
7. Implement real Git branch and PR workflow only after repository and credentials are configured.

## Everything Left To Do

### Foundation

- Initialize this workspace as a Git repository or connect it to the target GitHub repo.
- Decide the default base branch name: `main` is assumed for now.
- Add repository remote and verify push permissions.
- Create a real `.env` from `.env.example`.
- Confirm the production deployment target for backend, worker, frontend, MongoDB, and Redis.
- Add a simple CI workflow once the repo exists.

### MVP 1: Webhook + Backlog + One Task + PR

- Add persistent MongoDB job store behind the existing job store interface.
- Add repository configuration model: repo URL, local checkout path, default branch, GitHub installation/token reference, enabled triggers.
- Add secure GitHub webhook handling per repo.
- Store raw webhook deliveries for audit/debugging.
- Detect whether a push touches `BACKLOG.md`.
- Add worker job payload with repo path, trigger, branch base, and selected task constraints.
- Implement safe Git sync in worker: fetch, checkout base branch, pull latest.
- Stop if the target repository has dirty changes.
- Create task branch with format `feature/backlog-task-short-name`.
- Add actual Code Context Agent retrieval for relevant files only.
- Add one real Coder Agent implementation path.
- Stage only relevant changed files.
- Commit using the required commit format.
- Push branch.
- Open GitHub PR.
- Store PR URL on the job.
- Make the worker emit final status in the required output format.

### MVP 2: Reviewer + Test Agent

- Implement test command detection from `package.json`, `pyproject.toml`, `README`, and common lockfiles.
- Add Test Agent that runs lint/build/tests where available.
- Store command, stdout/stderr summary, exit code, and duration for each test run.
- Add Reviewer Agent that inspects the actual diff.
- Add acceptance criteria checker against the selected backlog task.
- Add fix loop with `max_fix_iterations = 3`.
- Add Fixer Agent that only applies reviewer/test fixes.
- Block PR creation if tests or review still fail after max iterations.
- Add minimal regression tests for backend job lifecycle.
- Add minimal frontend smoke/build validation.

### MVP 3: Async Multi-Agent + Model Routing

- Replace in-memory queue with BullMQ Redis adapter.
- Keep in-memory queue as local fallback.
- Add agent run records linked to each job.
- Track active agent, model tier, start/end time, cost estimate, and result.
- Add file-level lock manager.
- Enforce no two coder/fixer agents can write the same file at the same time.
- Allow Repository Scanner and Backlog Parser to run in parallel.
- Allow Reviewer and Test Agent to run in parallel after implementation.
- Add model routing policy: free, normal, premium.
- Add premium model justification logging before premium use.
- Add budget controls per repo and per job.
- Add cancellation support for running jobs.
- Add retry policy for transient infrastructure failures.

### MVP 4: React Live Dashboard

- Add real backend API client module instead of inline fetch calls.
- Add job detail route.
- Add repo list and repo settings screens.
- Add manual "run task" form with repo selection.
- Show current branch and base branch.
- Show live diff preview.
- Show file locks with owning agent.
- Show test command timeline.
- Show reviewer findings.
- Show fix iteration count.
- Show PR link with final status.
- Add job failure panel with human action needed.
- Add loading/error states for disconnected backend.
- Add frontend build/test setup.
- Add authentication if dashboard is exposed beyond local network.

### MVP 5: Controlled Permanent Auto-Run

- Add scheduler for periodic scans.
- Add repo-level enable/disable switch for auto-run.
- Add max jobs per hour/day.
- Add working hours or quiet hours policy.
- Add "require approval before PR" option.
- Add "allow failed PR" policy, default false.
- Add audit log for every automated decision.
- Add notification integrations: GitHub comments first, then Slack/Telegram if needed.
- Add pause button for all automation.
- Add dead-letter queue for failed jobs.

### Security And Safety

- Store secrets outside source control.
- Verify GitHub webhook signatures for every webhook.
- Avoid logging tokens or secrets.
- Limit filesystem access to configured repo paths.
- Validate repo paths before running Git commands.
- Never run destructive Git commands without explicit policy.
- Do not allow arbitrary shell commands from backlog text.
- Add allowlist for test/build commands.
- Add timeout for worker jobs and test commands.
- Add max diff size guard.
- Add branch naming sanitization.
- Add PR body sanitization for untrusted backlog text.

### Backend To Do

- Replace `InMemoryJobStore` with MongoDB implementation.
- Add store interface tests.
- Add BullMQ queue implementation.
- Add job status transition validation.
- Add structured logging.
- Add request validation.
- Add API error handling middleware equivalent for the current native HTTP server, or migrate to Fastify/Express if useful.
- Add CORS config via environment variable instead of wildcard.
- Add webhook delivery idempotency using GitHub delivery ID.
- Add health endpoints for MongoDB, Redis, and worker availability.

### Worker To Do

- Convert the current linear worker into a real LangGraph graph.
- Add typed state transitions.
- Add Repository Scanner Agent node.
- Add Backlog Parser Agent node.
- Add Planner Agent node.
- Add Code Context Agent node.
- Add Coder Agent node.
- Add Test Agent node.
- Add Reviewer Agent node.
- Add Fixer Agent node.
- Add Git Agent node.
- Add Notification Agent node.
- Add artifact output for execution plan and final report.
- Add support for dry-run mode.
- Add support for local-only mode without pushing.

### Frontend To Do

- Add TypeScript config.
- Add Vite config.
- Add reusable UI components.
- Add persisted selected job.
- Add event reconnect/backfill handling.
- Add clear empty states for no repos, no jobs, no tests, no PR.
- Add responsive polish for mobile.
- Add accessibility pass: focus states, labels, contrast, keyboard navigation.
- Add dashboard filtering by repo/status.

### Documentation To Do

- Document architecture with a sequence diagram.
- Document environment variables.
- Document local development setup.
- Document GitHub App/token setup.
- Document MongoDB and Redis setup.
- Document model routing policy.
- Document safety rules.
- Document how to add a new agent.
- Document how to write actionable `BACKLOG.md` tasks.
- Add troubleshooting section for Python on Windows.

### Tests To Add

- Backend unit tests for job creation.
- Backend unit tests for GitHub signature verification.
- Backend unit tests for backlog-update trigger detection.
- Backend integration test for manual job lifecycle.
- Worker tests for backlog parsing edge cases.
- Worker tests for branch name generation once implemented.
- Worker tests for unsafe/vague task rejection.
- Worker tests for dirty repository detection once Git logic exists.
- Frontend component tests for dashboard rendering.
- End-to-end smoke test from manual job to blocked MVP status.

### Decisions Still Needed

- Whether backend should stay native Node HTTP or move to Fastify/Express.
- Whether LangGraph worker should run as a child process per job or as a long-lived worker service.
- Whether GitHub auth will use a GitHub App, PAT, or installation token flow.
- Whether MongoDB schemas should be implemented with Mongoose or native Mongo driver.
- Whether Redis/BullMQ is required in local dev or only production.
- Which LLM providers and models map to free, normal, and premium tiers.
- How cost estimation will be calculated before provider integration.
- Whether PRs should be drafts by default.
- Whether failed validation should create no PR, draft PR, or issue/comment.

## Operating Principle

Prefer small, auditable PRs.

Never work directly on `main`.

Never pretend success when the orchestrator is missing credentials, tests, repository state, or agent capability.

## Current Configuration (2026-04-26)

- Git repository initialized with initial commits
- Dependencies installed for backend and frontend
- Backend configured with `dotenv` (reads from root `.env`)
- Backend port: **4311** (configured in `.env`)
- Frontend port: **5174** (Vite auto-assigns if 5173 taken)
- Frontend API base: `http://localhost:4311`
- Dashboard accessible at: `http://localhost:5174`

## Recent Changes

- Added `dotenv` to backend dependencies
- Configured backend to load `.env` from project root
- Updated frontend `apiBase` to use port 4311
- Created `.env` with working configuration
- Backend and frontend both start successfully
- Dashboard displays correctly with "No jobs yet" state
