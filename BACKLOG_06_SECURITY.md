# BACKLOG 06 - SECURITY AND SAFETY

## TODO

### TASK-SEC-001: Move secrets outside source control
priority: high
type: security
risk: high
models: normal
status: TODO
description:
Ensure all secrets are loaded from environment variables or a secret manager and never committed.

acceptance_criteria:
- `.env` is ignored
- `.env.example` contains no real secret
- README explains secret setup

files:
- .gitignore
- .env.example
- README.md

### TASK-SEC-002: Enforce GitHub webhook signatures
priority: high
type: security
risk: high
models: normal
status: TODO
description:
Require valid GitHub webhook HMAC signatures in production.

acceptance_criteria:
- Missing secret is allowed only in local development
- Invalid signature returns 401
- Signature verification is tested

files:
- apps/backend/src/services/github-webhook.js
- apps/backend/src/server.js
- apps/backend/tests/*

### TASK-SEC-003: Validate repository paths
priority: high
type: security
risk: high
models: premium
status: TODO
description:
Validate repository paths before worker or Git commands run to prevent filesystem escape.

acceptance_criteria:
- Repo path must be under configured workspace root
- Symlink/path traversal cases are rejected
- Failure is reported as blocked job

files:
- apps/backend/src/services/*
- apps/worker/src/orchestrator/*

### TASK-SEC-004: Add command allowlist
priority: high
type: security
risk: high
models: premium
status: TODO
description:
Prevent arbitrary shell commands from backlog text by using an allowlist for validation commands.

acceptance_criteria:
- Test commands come from trusted project manifests
- Backlog text cannot inject shell commands
- Commands have timeouts

files:
- apps/worker/src/orchestrator/*

### TASK-SEC-005: Add branch name sanitization
priority: high
type: security
risk: medium
models: normal
status: TODO
description:
Sanitize branch names derived from backlog task IDs and titles.

acceptance_criteria:
- Branch names cannot contain shell metacharacters
- Branch names cannot traverse refs
- Tests cover unsafe names

files:
- apps/worker/src/orchestrator/*
- apps/worker/tests/*

### TASK-SEC-006: Add max diff size guard
priority: medium
type: safety
risk: medium
models: normal
status: TODO
description:
Block or require approval when a generated diff exceeds a configured size.

acceptance_criteria:
- Max changed files can be configured
- Max diff lines can be configured
- Large diffs block automatic PR creation

files:
- apps/worker/src/orchestrator/*
- apps/backend/src/domain/*

### TASK-SEC-007: Add audit log
priority: high
type: audit
risk: medium
models: normal
status: TODO
description:
Record all automated decisions, agent runs, premium model use, approvals, blocks, commits, and PR creation.

acceptance_criteria:
- Audit entries are append-only
- Entries include timestamp and actor
- Dashboard can show audit history

files:
- apps/backend/src/domain/*
- apps/backend/src/services/*
- apps/frontend/src/*
