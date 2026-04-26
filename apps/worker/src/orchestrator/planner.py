from __future__ import annotations

from typing import Any


def create_execution_plan(task: dict[str, Any]) -> dict[str, Any]:
    files = task.get("files", [])
    return {
        "task_id": task["id"],
        "task_title": task["title"],
        "model_tier": task.get("models", "normal"),
        "impacted_files": files,
        "acceptance_criteria": task.get("acceptance_criteria", []),
        "validation_strategy": [
            "Inspect generated diff",
            "Run detected tests where possible",
            "Block PR creation if tests or review fail",
        ],
        "rollback_strategy": [
            "Keep work isolated on feature branch",
            "Abort before commit if validation fails",
            "Delete branch manually if job is abandoned",
        ],
        "agent_dispatch": [
            {"agent": "repository_scanner", "model": "free", "mode": "read_only"},
            {"agent": "backlog_parser", "model": "free", "mode": "read_only"},
            {"agent": "planner", "model": "normal", "mode": "read_only"},
            {"agent": "coder", "model": task.get("models", "normal"), "mode": "write_locked_files"},
        ],
    }
