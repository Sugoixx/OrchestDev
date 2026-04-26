# BACKLOG 10 - DOCUMENTATION

## TODO

### TASK-DOC-001: Add architecture sequence diagram
priority: high
type: documentation
risk: low
models: free
status: TODO
description:
Document the event-driven orchestration flow from GitHub webhook to PR creation.

acceptance_criteria:
- Diagram includes backend, queue, worker, agents, GitHub, and dashboard
- Diagram distinguishes MVP behavior from future behavior
- README links to the document

files:
- docs/architecture.md
- README.md

### TASK-DOC-002: Document environment variables
priority: high
type: documentation
risk: low
models: free
status: TODO
description:
Document every environment variable used by backend, worker, and frontend.

acceptance_criteria:
- Each variable has purpose, example, required/optional status
- Local and production differences are clear
- `.env.example` matches docs

files:
- docs/environment.md
- .env.example
- README.md

### TASK-DOC-003: Document local development setup
priority: high
type: documentation
risk: low
models: free
status: TODO
description:
Write step-by-step local setup instructions.

acceptance_criteria:
- Instructions cover dependency install
- Instructions cover backend and frontend startup
- Instructions cover running worker tests
- Windows Python note is included

files:
- README.md
- docs/local-development.md

### TASK-DOC-004: Document GitHub App or token setup
priority: high
type: documentation
risk: medium
models: normal
status: TODO
description:
Document the chosen GitHub authentication setup for pushing branches and opening PRs.

acceptance_criteria:
- Required permissions are listed
- Secret storage is documented
- Local testing approach is documented

files:
- docs/github-auth.md
- README.md

### TASK-DOC-005: Document model routing policy
priority: medium
type: documentation
risk: low
models: free
status: TODO
description:
Document free, normal, and premium model routing rules.

acceptance_criteria:
- Each agent role has default model tier
- Premium use cases are listed
- Premium justification requirement is documented

files:
- docs/model-routing.md
- README.md

### TASK-DOC-006: Document backlog task format
priority: high
type: documentation
risk: low
models: free
status: TODO
description:
Document how to write actionable backlog tasks for the orchestrator.

acceptance_criteria:
- Required fields are listed
- Good and bad examples are included
- Split backlog files are explained

files:
- docs/backlog-format.md
- README.md
- BACKLOG_INDEX.md
