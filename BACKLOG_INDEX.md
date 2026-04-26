# BACKLOG INDEX

This project uses split backlog files so the orchestrator can select small, safe batches.

## Files

- `BACKLOG.md`: current active backlog used by the worker. Currently promoted from `BACKLOG_03_MVP3.md` on 2026-04-26.
- `BACKLOG.finished.md`: archived initial foundation/current-state backlog.
- `BACKLOG.finished.2.md`: archived completed MVP 1 backlog.
- `BACKLOG.finished.3.md`: archived completed foundation split backlog.
- `BACKLOG.finished.4.md`: archived completed MVP 2 backlog.
- `BACKLOG_00_FOUNDATION.md`: completed and archived.
- `BACKLOG_01_MVP1.md`: completed and archived.
- `BACKLOG_02_MVP2.md`: completed and archived.
- `BACKLOG_03_MVP3.md`: promoted to `BACKLOG.md` on 2026-04-26.
- `BACKLOG_04_MVP4.md`: live React dashboard.
- `BACKLOG_05_MVP5.md`: controlled permanent auto-run.
- `BACKLOG_06_SECURITY.md`: secrets, shell safety, repository boundaries, auditability.
- `BACKLOG_07_BACKEND.md`: backend-specific implementation tasks.
- `BACKLOG_08_WORKER.md`: Python/LangGraph worker tasks.
- `BACKLOG_09_FRONTEND.md`: frontend-specific tasks.
- `BACKLOG_10_DOCS.md`: documentation tasks.
- `BACKLOG_11_TESTS.md`: test coverage tasks.
- `BACKLOG_12_DECISIONS.md`: product/architecture decisions requiring human confirmation.

## Selection Guidance

Prefer tasks in this order for implementation:

1. Foundation tasks that unblock local development.
2. MVP 1 tasks that make one complete manual job possible.
3. Backend and worker tasks needed by MVP 1.
4. MVP 2 validation tasks.
5. Dashboard expansion.
6. Permanent automation only after safety controls exist.

Avoid selecting tasks from `BACKLOG_12_DECISIONS.md` automatically. Those require human direction.
