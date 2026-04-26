from __future__ import annotations

import json
import os
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from coder import apply_coder_operations
from backlog import ensure_active_backlog, select_next_task
from context import retrieve_code_context
from debate import run_debate_gate
from events import emit, fail
from fixer import apply_fixer_iteration
from planner import create_execution_plan
from report import build_final_report
from reviewer import review_diff
from scanner import scan_repository
from state import OrchestratorState
from validation import run_test_commands, summarize_test_results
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

def check_cancellation(job_id: str) -> bool:
    backend_url = os.environ.get("BACKEND_URL")
    if not backend_url:
        return False
    try:
        url = f"{backend_url}/jobs/{job_id}"
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=2) as resp:
            data = json.loads(resp.read().decode())
            job_data = data.get("job", {})
            return job_data.get("cancelRequested", False) is True
    except Exception:
        return False



def main() -> None:
    payload = load_job_payload()
    job_id = os.environ.get("JOB_ID", "unknown")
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

    # Premium justification check
    model_tier = selected.get("models", "normal")
    if model_tier == "premium":
        justification = payload.get("premiumJustification") or selected.get("premiumJustification")
        if not justification:
            fail("Premium model usage requires a justification (provide 'premiumJustification' in payload).", {"status": "blocked", "activeAgent": None})
            sys.exit(1)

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
    acceptance_evidence = payload.get("acceptanceEvidence") if isinstance(payload.get("acceptanceEvidence"), dict) else {}
    fixer_operations = payload.get("fixerOperations") if isinstance(payload.get("fixerOperations"), list) else []
    max_fix_iterations = int(payload.get("maxFixIterations", state.max_fix_iterations))

    debate_result: dict | None = None
    test_results: dict = {"passed": False, "results": []}
    test_summary: list[str] = []
    review: dict = {"decision": "BLOCKED", "notes": "Validation did not run."}

    while True:
        # Check for cancellation request
        if check_cancellation(job_id):
            fail("Job cancelled by user.", {"status": "blocked", "activeAgent": None})
            sys.exit(0)

        changed_files = get_changed_files(repo_path)
        relevant_changed_files = filter_relevant_files(changed_files, state.relevant_files)
        if not relevant_changed_files:
            fail(
                "No relevant implementation diff was produced; refusing to commit, push, or open a PR.",
                {"status": "blocked", "activeAgent": None, "changedFiles": changed_files},
            )
            sys.exit(1)

        test_results, review = run_parallel_validation(
            repo_path=repo_path,
            task=selected,
            changed_files=changed_files,
            relevant_changed_files=relevant_changed_files,
            test_commands=test_commands,
            acceptance_evidence=acceptance_evidence,
            timeout_seconds=int(payload.get("testTimeoutSeconds", 120)),
        )
        state.test_results = test_results
        state.review_result = review
        test_summary = summarize_test_results(test_results)

        emit(
            "validation_completed",
            "Test Agent and Reviewer Agent completed.",
            {
                "activeAgent": "debate_judge",
                "tests": test_summary,
                "testResults": test_results,
                "review": review,
                "fixIterations": state.fix_iterations,
            },
        )

        if test_results["passed"] and review["decision"] == "APPROVED":
            debate_result = run_debate_gate(
                repo_path=repo_path,
                task=selected,
                changed_files=relevant_changed_files,
                test_results=test_results,
                review=review,
                known_limitations=["MVP coder path applies explicit locked file operations from the job payload."],
            )
            emit(
                "debate_completed",
                f"Pre-PR debate decision: {debate_result['decision']}.",
                {
                    "activeAgent": "git" if debate_result["decision"] == "APPROVED" else "fixer",
                    "debateResult": debate_result,
                    "fixIterations": state.fix_iterations,
                },
            )
            if debate_result["decision"] == "APPROVED":
                break
            if debate_result["decision"] == "BLOCKED":
                fail(
                    "Pre-PR debate blocked the job; refusing push and PR creation.",
                    {"status": "blocked", "activeAgent": None, "debateResult": debate_result},
                )
                sys.exit(1)

        if state.fix_iterations >= max_fix_iterations:
            fail(
                "Validation still fails after maximum fixer iterations; refusing commit, push, and PR creation.",
                {
                    "status": "failed",
                    "activeAgent": None,
                    "tests": test_summary,
                    "review": review,
                    "debateResult": debate_result,
                    "fixIterations": state.fix_iterations,
                },
            )
            sys.exit(1)

        try:
            fix_result = apply_fixer_iteration(
                repo_path,
                fixer_operations,
                state.fix_iterations,
                state.relevant_files,
            )
        except RuntimeError as error:
            fail(
                str(error),
                {
                    "status": "blocked",
                    "activeAgent": None,
                    "tests": test_summary,
                    "review": review,
                    "debateResult": debate_result,
                    "fixIterations": state.fix_iterations,
                },
            )
            sys.exit(1)

        state.fix_iterations += 1
        emit(
            "fixes_required",
            f"Fixer applied iteration {state.fix_iterations}: {fix_result.summary}.",
            {
                "activeAgent": "test_agent",
                "changedFiles": get_changed_files(repo_path),
                "fixIterations": state.fix_iterations,
            },
        )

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

### Debate
Decision: {debate_result['decision'] if debate_result else 'not run'}

{debate_result['judge'] if debate_result else 'No debate result recorded.'}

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
            "debateResult": debate_result,
            "fixIterations": state.fix_iterations,
            "finalReport": build_final_report(
                status="job_completed",
                task=selected,
                branch=branch_name,
                changed_files=relevant_changed_files,
                tests=test_summary,
                review=review,
                commit=commit_hash,
                pr_url=pr["url"],
                notes=[
                    "MVP coder path used explicit locked operations.",
                    f"Pre-PR debate decision: {debate_result['decision'] if debate_result else 'not run'}.",
                ],
            ),
        },
    )


def run_parallel_validation(
    *,
    repo_path: Path,
    task: dict,
    changed_files: list[str],
    relevant_changed_files: list[str],
    test_commands: list[str],
    acceptance_evidence: dict,
    timeout_seconds: int,
) -> tuple[dict, dict]:
    with ThreadPoolExecutor(max_workers=2) as executor:
        tests_future = executor.submit(run_test_commands, repo_path, test_commands, timeout_seconds)
        review_future = executor.submit(
            review_diff,
            repo_path,
            task,
            changed_files,
            relevant_changed_files,
            acceptance_evidence,
        )
        return tests_future.result(), review_future.result()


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
