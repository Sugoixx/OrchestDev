from __future__ import annotations

import os
import sys
from pathlib import Path

from backlog import parse_backlog, read_backlog, select_next_task
from events import emit, fail
from planner import create_execution_plan
from scanner import scan_repository
from state import OrchestratorState
from git_ops import (
    is_git_repository,
    is_working_tree_clean,
    get_current_branch,
    fetch_latest,
    checkout_branch,
    commit_changes,
    push_branch,
    create_pull_request,
    generate_branch_name,
    safe_git_operation,
)


def main() -> None:
    repo_path = Path(os.environ.get("REPO_WORKDIR", ".")).resolve()
    backlog_path = repo_path / os.environ.get("BACKLOG_PATH", "BACKLOG.md")
    base_branch = os.environ.get("BASE_BRANCH", "main")
    state = OrchestratorState(trigger=os.environ.get("TRIGGER", "manual"))

    emit("task_selected", "Repository scanner and backlog parser started.", {"activeAgent": "repository_scanner"})

    # Check if it's a git repo
    if not is_git_repository(repo_path):
        fail("Not a git repository.", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    # Check for dirty working tree
    if not is_working_tree_clean(repo_path):
        fail("Repository has uncommitted changes. Please commit or stash them.", {"status": "blocked", "activeAgent": None})
        sys.exit(1)

    current_branch = get_current_branch(repo_path)
    if current_branch == base_branch:
        emit("plan_created", f"On base branch '{base_branch}', fetching latest.", {"activeAgent": "planner"})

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
    state.status = "running"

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

    # Git operations: fetch, checkout branch, commit, push, PR
    branch_name = generate_branch_name(selected["id"], selected["title"])

    # Fetch latest
    success, msg = safe_git_operation(repo_path, "fetch", base_branch=base_branch)
    if not success:
        fail(f"Failed to fetch: {msg}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    # Checkout new branch
    success, msg = safe_git_operation(repo_path, "checkout", branch_name, create=True)
    if not success:
        fail(f"Failed to checkout branch: {msg}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    emit("branch_created", f"Created branch {branch_name}.", {"activeAgent": "git"})

    # TODO: Real code edits would go here (coder agent)
    # For now, we simulate a change by touching a file
    # This is where the coder agent would modify files.

    # Commit changes
    commit_msg = f"{selected['id']}: {selected['title']}\n\nSelected from BACKLOG.md"
    success, commit_hash = safe_git_operation(repo_path, "commit", commit_msg)
    if not success:
        fail(f"Failed to commit: {commit_hash}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    emit("changes_committed", f"Committed {commit_hash}.", {"activeAgent": "git"})

    # Push branch
    success, msg = safe_git_operation(repo_path, "push", branch_name)
    if not success:
        fail(f"Failed to push: {msg}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    emit("branch_pushed", f"Pushed {branch_name} to origin.", {"activeAgent": "git"})

    # Create PR (placeholder)
    repo_name = os.environ.get("GITHUB_REPO", "unknown/repo")
    pr_body = f"""## Task: {selected['id']}

{selected['title']}

### Changed files
{chr(10).join(f"- {f}" for f in state.relevant_files) or "- None"}

### Tests
- TODO: Add test results.

### Review
- TODO: Add review results.

### Known limitations
- MVP scaffold, real agents not yet enabled.
"""
    pr = create_pull_request(repo_name, base_branch, branch_name, selected["title"], pr_body)

    emit(
        "pr_created",
        f"PR created: {pr['url']}",
        {
            "prUrl": pr["url"],
            "status": "completed",
            "activeAgent": None,
            "review": {
                "decision": "APPROVED",
                "notes": "MVP PR created successfully (real agents pending).",
            },
        },
    )


if __name__ == "__main__":
    main()
