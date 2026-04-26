# Async Coding Orchestrator

MVP scaffold for an event-driven multi-agent coding system.

The intended flow is:

1. GitHub webhook, manual dashboard action, or scheduled scan creates a job.
2. The backend records the job and queues it.
3. The backend launches the Python orchestration worker.
4. The worker reads `BACKLOG.md`, selects one safe task, and emits lifecycle events.
5. The dashboard follows the active job in real time.
6. Admin panel to add git repo with auth (Connect to Github?)

This first version is intentionally conservative: it does not run forever, does not merge automatically, and does not pretend to have completed coding work until real agents and Git credentials are configured.

## Local Development

Prerequisites: Node.js (v24+), Python 3.x

```powershell
# Install dependencies
cd apps/backend && npm install
cd apps/frontend && npm install

# Configure environment
cp .env.example .env
# Edit .env with your settings (ports, paths, secrets)

# Start backend (default: http://localhost:4311)
cd apps/backend && node src/server.js

# Start frontend (default: http://localhost:5173 or next available)
cd apps/frontend && npm run dev
```

The backend uses `dotenv` to load configuration from the root `.env` file. Current defaults:
- Backend: `http://localhost:4311`
- Frontend: `http://localhost:5174` (or next available port)
- API Base for frontend: `http://localhost:4311`

The backend defaults to an in-memory queue and job store so the MVP can run before MongoDB, Redis, and BullMQ are connected.

## Useful Endpoints

- `POST /webhooks/github` receives GitHub push events.
- `POST /jobs/run-task` manually starts one orchestration job.
- `GET /jobs` lists recent jobs.
- `GET /jobs/:id` returns one job.
- `GET /events` streams job updates over Server-Sent Events.

## MVP Roadmap

- MVP 1: Webhook GitHub, `BACKLOG.md` read, one selected task, worker job lifecycle.
- MVP 2: Add real test and reviewer agents.
- MVP 3: Add async multi-agent dispatch and model routing.
- MVP 4: Add full React live dashboard.
- MVP 5: Add controlled permanent auto-run with policies and budgets.
