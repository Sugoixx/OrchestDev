# BACKLOG 07 - BACKEND

## TODO

### TASK-BE-001: Add MongoDB job store
priority: high
type: backend
risk: medium
models: normal
status: TODO
description:
Replace or complement the in-memory job store with a MongoDB-backed implementation behind the same interface.

acceptance_criteria:
- Jobs survive backend restart
- Existing job API behavior is preserved
- Store adapter is selected by environment variable

files:
- apps/backend/src/services/job-store.js
- apps/backend/src/services/*
- apps/backend/src/server.js

### TASK-BE-002: Add store interface tests
priority: high
type: backend
risk: low
models: normal
status: TODO
description:
Add tests that verify in-memory and MongoDB stores implement the same behavior.

acceptance_criteria:
- Create, list, get, update, and addEvent are covered
- Tests can run without MongoDB for in-memory store
- MongoDB tests are optional or integration-tagged

files:
- apps/backend/tests/*
- apps/backend/src/services/*

### TASK-BE-003: Add job status transition validation
priority: medium
type: backend
risk: medium
models: normal
status: TODO
description:
Prevent invalid job status transitions such as completed to running.

acceptance_criteria:
- Allowed transitions are defined centrally
- Invalid transitions return clear errors
- Existing normal flow still works

files:
- apps/backend/src/domain/job.js
- apps/backend/src/services/job-store.js

### TASK-BE-004: Add structured logging
priority: medium
type: backend
risk: low
models: normal
status: TODO
description:
Replace ad hoc console logs with structured logs for requests, jobs, worker launches, and failures.

acceptance_criteria:
- Logs include job ID when available
- Errors include stage and message
- Secrets are not logged

files:
- apps/backend/src/*

### TASK-BE-005: Add request validation
priority: medium
type: backend
risk: medium
models: normal
status: TODO
description:
Validate API request bodies for manual jobs, repository configuration, and webhook payload assumptions.

acceptance_criteria:
- Invalid manual job payload returns 400
- Unknown repo returns clear error
- JSON parse errors return 400 instead of silent empty object where appropriate

files:
- apps/backend/src/server.js
- apps/backend/src/domain/*

### TASK-BE-006: Configure CORS safely
priority: medium
type: backend
risk: medium
models: normal
status: TODO
description:
Replace wildcard CORS with configurable allowed origins.

acceptance_criteria:
- Localhost works in development
- Production allowed origins come from environment variable
- Unknown origins are rejected when configured

files:
- apps/backend/src/server.js
- .env.example

### TASK-BE-007: Add health checks for dependencies
priority: medium
type: backend
risk: low
models: normal
status: TODO
description:
Expose health checks for backend, MongoDB, Redis, and worker availability.

acceptance_criteria:
- `/health` still returns basic process health
- Dependency health endpoint reports MongoDB and Redis status
- Worker command availability is checked

files:
- apps/backend/src/server.js
- apps/backend/src/services/*
