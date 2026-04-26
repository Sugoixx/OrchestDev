from __future__ import annotations

import os
import json
import sys
from pathlib import Path

from coder import apply_coder_operations
from backlog import ensure_active_backlog, select_next_task
from context import retrieve_code_context
from events import emit, fail
from planner import create_execution_plan
from report import build_final_report
from scanner import scan_repository
from state import OrchestratorState
from validation import review_diff, run_test_commands, summarize_test_results
from git_ops import (
    is_git_repository,
    is_working_tree_clean,
    get_current_branch,
    get_changed_files,
    filter_relevant_files,
    create_pull_request,
    generate_branch_name,
    has_remote,
    safe_git_operation,
)


def main() -> None:
    payload = load_job_payload()
    repo_path = Path(os.environ.get("REPO_WORKDIR", ".")).resolve()
    backlog_path = repo_path / os.environ.get("BACKLOG_PATH", "BACKLOG.md")
    base_branch = os.environ.get("BASE_BRANCH", "main")
    state = OrchestratorState(
        repo_url=str(payload.get("repoUrl", "")),
        branch_base=base_branch,
        trigger=os.environ.get("TRIGGER", "manual"),
    )

    emit("task_selected", "Repository scanner and backlog parser started.", {"activeAgent": "repository_scanner"})

    if not is_git_repository(repo_path):
        fail("Not a git repository.", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    current_branch = get_current_branch(repo_path)
    state.current_branch = current_branch
    if current_branch == base_branch:
        emit("plan_created", f"On base branch '{base_branch}', fetching latest.", {"activeAgent": "planner"})

    try:
        active_backlog = ensure_active_backlog(backlog_path)
        state.repo_summary = scan_repository(repo_path)
        state.backlog_raw = active_backlog.raw
        state.tasks = active_backlog.tasks
    except FileNotFoundError as error:
        state.status = "blocked"
        state.errors.append(str(error))
        fail(str(error), {"status": "blocked", "activeAgent": None})

    if active_backlog.archived_to or active_backlog.promoted_from:
        emit(
            "backlog_rotated",
            (
                f"Active backlog is {active_backlog.path.name}; "
                f"promoted from {active_backlog.promoted_from.name if active_backlog.promoted_from else 'none'}."
            ),
            {"activeAgent": "backlog_parser"},
        )

    if not is_working_tree_clean(repo_path):
        fail("Repository has uncommitted changes. Please commit or stash them before autonomous coding.", {"status": "blocked", "activeAgent": None})
        sys.exit(1)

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
        fail(f"No actionable TODO task found in {active_backlog.path.name}.", {"status": "blocked", "activeAgent": None})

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

    branch_name = generate_branch_name(selected["id"], selected["title"])

    if not has_remote(repo_path):
        fail("No git remote named 'origin' is configured; refusing fetch, push, and PR creation.", {"status": "blocked", "activeAgent": None})
        sys.exit(1)

    success, msg = safe_git_operation(repo_path, "sync_base", base_branch=base_branch)
    if not success:
        fail(f"Failed to sync base branch: {msg}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    success, msg = safe_git_operation(repo_path, "checkout", branch_name, create=True)
    if not success:
        fail(f"Failed to checkout branch: {msg}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    emit("branch_created", f"Created branch {branch_name}.", {"activeAgent": "git"})

    code_context = retrieve_code_context(repo_path, state.relevant_files)
    emit(
        "context_retrieved",
        f"Retrieved {len(code_context.files)} relevant file(s).",
        {
            "activeAgent": "code_context",
            "relevantFiles": code_context.files,
            "missingContextPatterns": code_context.missing_patterns,
        },
    )

    coder_operations = payload.get("coderOperations") or payload.get("codeOperations") or []
    if not isinstance(coder_operations, list):
        fail("coderOperations must be a list.", {"status": "blocked", "activeAgent": None})
        sys.exit(1)

    try:
        coder_result = apply_coder_operations(repo_path, coder_operations, state.relevant_files)
    except RuntimeError as error:
        fail(str(error), {"status": "blocked", "activeAgent": None})
        sys.exit(1)

    emit(
        "coding_completed",
        coder_result.summary,
        {
            "activeAgent": "test_agent",
            "changedFiles": coder_result.changed_files,
        },
    )

    changed_files = get_changed_files(repo_path)
    relevant_changed_files = filter_relevant_files(changed_files, state.relevant_files)
    if not relevant_changed_files:
        fail(
            "No relevant implementation diff was produced; refusing to commit, push, or open a PR.",
            {"status": "blocked", "activeAgent": None, "changedFiles": changed_files},
        )
        sys.exit(1)

    test_commands = normalize_string_list(payload.get("testCommands")) or state.repo_summary.get("likely_commands", [])
    state.test_commands = test_commands
    test_results = run_test_commands(repo_path, test_commands)
    state.test_results = test_results
    test_summary = summarize_test_results(test_results)
    emit(
        "tests_running",
        "Validation commands completed.",
        {
            "activeAgent": "reviewer",
            "tests": test_summary,
            "testResults": test_results,
        },
    )
    if not test_results["passed"]:
        fail("Validation failed; refusing commit, push, and PR creation.", {"status": "failed", "activeAgent": None, "tests": test_summary})
        sys.exit(1)

    review = review_diff(changed_files, relevant_changed_files)
    state.review_result = review
    emit("review_started", review["notes"], {"activeAgent": "reviewer", "review": review})
    if review["decision"] != "APPROVED":
        fail("Review did not approve the diff; refusing commit, push, and PR creation.", {"status": "blocked", "activeAgent": None, "review": review})
        sys.exit(1)

    commit_msg = f"feat({selected['id'].lower()}): {selected['title']}"
    success, commit_hash = safe_git_operation(repo_path, "commit", commit_msg, files=relevant_changed_files)
    if not success:
        fail(f"Failed to commit: {commit_hash}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    emit("changes_committed", f"Committed {commit_hash}.", {"activeAgent": "git", "changedFiles": relevant_changed_files})

    success, msg = safe_git_operation(repo_path, "push", branch_name)
    if not success:
        fail(f"Failed to push: {msg}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    emit("branch_pushed", f"Pushed {branch_name} to origin.", {"activeAgent": "git"})

    repo_name = os.environ.get("GITHUB_REPO", "unknown/repo")
    pr_body = f"""## Task: {selected['id']}

{selected['title']}

### Changed files
{chr(10).join(f"- {f}" for f in state.relevant_files) or "- None"}

### Tests
{chr(10).join(f"- {line}" for line in test_summary) or "- Not run"}

### Review
Decision: {review['decision']}

{review['notes']}

### Known limitations
- MVP coder path applies explicit locked file operations from the job payload.
"""
    try:
        pr = create_pull_request(repo_name, base_branch, branch_name, selected["title"], pr_body)
    except RuntimeError as error:
        fail(f"Failed to create PR: {error}", {"status": "failed", "activeAgent": None})
        sys.exit(1)

    emit(
        "pr_created",
        f"PR created: {pr['url']}",
        {
            "prUrl": pr["url"],
            "status": "completed",
            "activeAgent": None,
            "review": review,
            "finalReport": build_final_report(
                status="job_completed",
                task=selected,
                branch=branch_name,
                changed_files=relevant_changed_files,
                tests=test_summary,
                review=review,
                commit=commit_hash,
                pr_url=pr["url"],
                notes=["MVP coder path used explicit locked operations."],
            ),
        },
    )


def load_job_payload() -> dict:
    raw = os.environ.get("JOB_PAYLOAD_JSON", "")
    if not raw:
        return {}
    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:
        return {}
    return payload if isinstance(payload, dict) else {}


def normalize_string_list(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, str) and item.strip()]


if __name__ == "__main__":
    main()
