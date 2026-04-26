from __future__ import annotations

from dataclasses import dataclass
import re
from pathlib import Path
from typing import Any

TASK_HEADING = re.compile(r"^###\s+(?P<id>[A-Z]+(?:-[A-Z0-9]+)*-\d+):\s+(?P<title>.+?)\s*$")
FIELD = re.compile(r"^(?P<key>[a-zA-Z_]+):\s*(?P<value>.*?)\s*$")
SPLIT_BACKLOG = re.compile(r"^BACKLOG_(?P<order>\d+)_.+\.md$")

ACTIONABLE_STATUSES = {"TODO"}
COMPLETED_STATUSES = {"DONE", "COMPLETED"}
UNSAFE_RISKS = {"critical"}


@dataclass(frozen=True)
class ActiveBacklog:
    path: Path
    raw: str
    tasks: list[dict[str, Any]]
    archived_to: Path | None = None
    promoted_from: Path | None = None


def read_backlog(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"BACKLOG.md not found at {path}")
    return path.read_text(encoding="utf-8")


def ensure_active_backlog(path: Path) -> ActiveBacklog:
    """Return an active BACKLOG.md, promoting the next numbered backlog if needed."""
    if path.name != "BACKLOG.md":
        raw = read_backlog(path)
        return ActiveBacklog(path=path, raw=raw, tasks=parse_backlog(raw))

    archived_to: Path | None = None
    promoted_from: Path | None = None

    if path.exists():
        raw = read_backlog(path)
        tasks = parse_backlog(raw)
        if not all_tasks_completed(tasks):
            return ActiveBacklog(path=path, raw=raw, tasks=tasks)

        if discover_next_backlog(path.parent) is None:
            raise FileNotFoundError("BACKLOG.md is completed, but no next BACKLOG_XX_*.md file exists to promote.")

        archived_to = next_archive_path(path)
        path.rename(archived_to)

    promoted_from = promote_next_backlog(path.parent, path)
    if promoted_from is None:
        if archived_to is not None:
            raise FileNotFoundError("All backlog files are completed; no next BACKLOG_XX_*.md file exists.")
        raise FileNotFoundError(f"BACKLOG.md not found at {path} and no BACKLOG_XX_*.md file is available.")

    raw = read_backlog(path)
    return ActiveBacklog(
        path=path,
        raw=raw,
        tasks=parse_backlog(raw),
        archived_to=archived_to,
        promoted_from=promoted_from,
    )


def all_tasks_completed(tasks: list[dict[str, Any]]) -> bool:
    return bool(tasks) and all(task.get("status", "").upper() in COMPLETED_STATUSES for task in tasks)


def promote_next_backlog(repo_path: Path, active_path: Path) -> Path | None:
    next_backlog = discover_next_backlog(repo_path)
    if next_backlog is None:
        return None
    next_backlog.rename(active_path)
    return next_backlog


def discover_next_backlog(repo_path: Path) -> Path | None:
    candidates: list[tuple[int, str, Path]] = []
    for candidate in repo_path.glob("BACKLOG_*.md"):
        match = SPLIT_BACKLOG.match(candidate.name)
        if match and not numbered_backlog_completed(candidate):
            candidates.append((int(match.group("order")), candidate.name, candidate))

    if not candidates:
        return None

    return sorted(candidates)[0][2]


def numbered_backlog_completed(path: Path) -> bool:
    try:
        tasks = parse_backlog(path.read_text(encoding="utf-8"))
    except OSError:
        return False
    return all_tasks_completed(tasks)


def next_archive_path(active_path: Path) -> Path:
    base = active_path.with_name("BACKLOG.finished.md")
    if not base.exists():
        return base

    counter = 2
    while True:
        candidate = active_path.with_name(f"BACKLOG.finished.{counter}.md")
        if not candidate.exists():
            return candidate
        counter += 1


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
