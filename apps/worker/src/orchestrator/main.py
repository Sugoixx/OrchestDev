from __future__ import annotations

import os
import sys
from pathlib import Path

from backlog import parse_backlog, read_backlog, select_next_task
from events import emit, fail
from planner import create_execution_plan
from scanner import scan_repository
from state import OrchestratorState


def main() -> None:
    repo_path = Path(os.environ.get("REPO_WORKDIR", ".")).resolve()
    backlog_path = repo_path / os.environ.get("BACKLOG_PATH", "BACKLOG.md")
    state = OrchestratorState(trigger=os.environ.get("TRIGGER", "manual"))

    emit("task_selected", "Repository scanner and backlog parser started.", {"activeAgent": "repository_scanner"})

    try:
        state.repo_summary = scan_repository(repo_path)
        state.backlog_raw = read_backlog(backlog_path)
        state.tasks = parse_backlog(state.backlog_raw)
    except FileNotFoundError as error:
        state.status = "blocked"
        state.errors.append(str(error))
        fail(str(error), {"status": "blocked", "activeAgent": None})

    emit(
        "plan_created",
        f"Detected {len(state.tasks)} backlog task(s).",
        {
            "activeAgent": "planner",
            "tests": state.repo_summary.get("likely_commands", []),
        },
    )

    selected = select_next_task(state.tasks)
    if selected is None:
        state.status = "blocked"
        fail("No actionable TODO task found in BACKLOG.md.", {"status": "blocked", "activeAgent": None})

    state.selected_task = selected
    state.execution_plan = create_execution_plan(selected)
    state.relevant_files = selected.get("files", [])
    state.file_locks = {file_name: "coder" for file_name in state.relevant_files}
    state.status = "blocked"

    emit(
        "task_selected",
        f"Selected {selected['id']}: {selected['title']}.",
        {
            "selectedTask": selected,
            "activeAgent": "coder",
            "modelUsed": state.execution_plan["model_tier"],
            "lockedFiles": state.relevant_files,
            "estimatedCostUsd": 0,
        },
    )

    emit(
        "job_failed",
        "MVP scaffold stops before autonomous code edits, commits, push, and PR creation.",
        {
            "status": "blocked",
            "activeAgent": None,
            "review": {
                "decision": "BLOCKED",
                "notes": "Real coder, tester, reviewer, and GitHub credentials are not enabled yet.",
            },
        },
    )
    sys.exit(2)


if __name__ == "__main__":
    main()
