from __future__ import annotations

import re
from pathlib import Path
from typing import Any

TASK_HEADING = re.compile(r"^###\s+(?P<id>[A-Z]+(?:-[A-Z0-9]+)*-\d+):\s+(?P<title>.+?)\s*$")
FIELD = re.compile(r"^(?P<key>[a-zA-Z_]+):\s*(?P<value>.*?)\s*$")

ACTIONABLE_STATUSES = {"TODO"}
UNSAFE_RISKS = {"critical"}


def read_backlog(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"BACKLOG.md not found at {path}")
    return path.read_text(encoding="utf-8")


def parse_backlog(markdown: str) -> list[dict[str, Any]]:
    tasks: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    current_multiline: str | None = None

    for raw_line in markdown.splitlines():
        line = raw_line.rstrip()
        heading = TASK_HEADING.match(line)
        if heading:
            if current:
                tasks.append(current)
            current = {
                "id": heading.group("id"),
                "title": heading.group("title"),
                "status": "NEEDS_HUMAN_CLARIFICATION",
                "priority": "medium",
                "risk": "medium",
                "type": "task",
                "description": "",
                "acceptance_criteria": [],
                "files": [],
            }
            current_multiline = None
            continue

        if current is None:
            continue

        field = FIELD.match(line)
        if field:
            key = field.group("key")
            value = field.group("value")
            if key in {"description", "acceptance_criteria", "files"} and value == "":
                current_multiline = key
            else:
                current[key] = value
                current_multiline = None
            continue

        if current_multiline == "description":
            current["description"] = (current["description"] + "\n" + line).strip()
        elif current_multiline in {"acceptance_criteria", "files"} and line.strip().startswith("- "):
            current[current_multiline].append(line.strip()[2:])

    if current:
        tasks.append(current)

    return [classify_task(task) for task in tasks]


def classify_task(task: dict[str, Any]) -> dict[str, Any]:
    description = task.get("description", "").strip()
    acceptance = task.get("acceptance_criteria", [])
    files = task.get("files", [])
    status = task.get("status", "NEEDS_HUMAN_CLARIFICATION").upper()
    risk = task.get("risk", "medium").lower()

    actionable = (
        status in ACTIONABLE_STATUSES
        and risk not in UNSAFE_RISKS
        and bool(description)
        and bool(acceptance)
        and bool(files)
    )

    return {
        **task,
        "status": status,
        "risk": risk,
        "actionable": actionable,
        "needs_human_reason": None if actionable else explain_non_actionable(task),
    }


def explain_non_actionable(task: dict[str, Any]) -> str:
    if task.get("status", "").upper() != "TODO":
        return "Task is not in TODO status."
    if task.get("risk", "").lower() in UNSAFE_RISKS:
        return "Task risk is too high for automatic selection."
    if not task.get("description", "").strip():
        return "Task has no description."
    if not task.get("acceptance_criteria"):
        return "Task has no acceptance criteria."
    if not task.get("files"):
        return "Task does not declare impacted files."
    return "Task is too vague."


def select_next_task(tasks: list[dict[str, Any]]) -> dict[str, Any] | None:
    priority_rank = {"high": 0, "medium": 1, "low": 2}
    risk_rank = {"low": 0, "medium": 1, "high": 2}
    actionable = [task for task in tasks if task["actionable"]]
    actionable.sort(
        key=lambda task: (
            risk_rank.get(task.get("risk", "medium"), 1),
            priority_rank.get(task.get("priority", "medium"), 1),
            task.get("id", ""),
        )
    )
    return actionable[0] if actionable else None
