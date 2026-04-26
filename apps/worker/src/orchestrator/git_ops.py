"""Git operations for the orchestrator worker."""
from __future__ import annotations

import fnmatch
import os
import re
import subprocess
from pathlib import Path
from typing import Any


def is_git_repository(repo_path: Path) -> bool:
    """Check if the given path is a git repository."""
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--is-inside-work-tree"],
            cwd=str(repo_path),
            capture_output=True,
            text=True,
            check=False,
        )
        return result.returncode == 0
    except FileNotFoundError:
        return False


def is_working_tree_clean(repo_path: Path) -> bool:
    """Check if the working tree is clean."""
    return len(get_changed_files(repo_path)) == 0


def get_changed_files(repo_path: Path) -> list[str]:
    """Return changed, staged, deleted, renamed, and untracked paths."""
    result = subprocess.run(
        ["git", "status", "--porcelain"],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=False,
    )

    files: list[str] = []
    for line in result.stdout.splitlines():
        if not line:
            continue
        path = line[3:].strip()
        if " -> " in path:
            path = path.split(" -> ", 1)[1]
        files.append(path.replace("\\", "/"))
    return files


def filter_relevant_files(changed_files: list[str], allowed_patterns: list[str]) -> list[str]:
    """Keep only changed files declared in the selected backlog task scope."""
    normalized_patterns = [pattern.replace("\\", "/") for pattern in allowed_patterns]
    relevant: list[str] = []
    for changed_file in changed_files:
        if any(fnmatch.fnmatch(changed_file, pattern) for pattern in normalized_patterns):
            relevant.append(changed_file)
    return relevant


def get_current_branch(repo_path: Path) -> str:
    """Get the current branch name."""
    result = subprocess.run(
        ["git", "branch", "--show-current"],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout.strip()


def has_remote(repo_path: Path, remote: str = "origin") -> bool:
    result = subprocess.run(
        ["git", "remote"],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=False,
    )
    return remote in result.stdout.split()


def fetch_latest(repo_path: Path, base_branch: str = "main") -> None:
    """Fetch latest changes from remote."""
    if not has_remote(repo_path):
        raise RuntimeError("No git remote named 'origin' is configured.")
    subprocess.run(
        ["git", "fetch", "origin", base_branch],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True,
    )


def sync_base_branch(repo_path: Path, base_branch: str = "main") -> None:
    """Fetch, checkout, and fast-forward the configured base branch."""
    if not has_remote(repo_path):
        raise RuntimeError("No git remote named 'origin' is configured.")
    fetch_latest(repo_path, base_branch)
    checkout_branch(repo_path, base_branch)
    subprocess.run(
        ["git", "pull", "--ff-only", "origin", base_branch],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True,
    )


def checkout_branch(repo_path: Path, branch: str, create: bool = False) -> None:
    """Checkout a branch, optionally creating it."""
    cmd = ["git", "checkout"]
    if create:
        cmd.extend(["-b", branch])
    else:
        cmd.append(branch)
    subprocess.run(
        cmd,
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True,
    )


def commit_changes(repo_path: Path, message: str, files: list[str]) -> str:
    """Stage selected files and commit. Returns the commit hash."""
    if not files:
        raise RuntimeError("No relevant changed files to commit.")

    subprocess.run(
        ["git", "add", "--", *files],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True,
    )
    subprocess.run(
        ["git", "commit", "-m", message],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True,
    )
    result = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True,
    )
    return result.stdout.strip()


def push_branch(repo_path: Path, branch: str) -> None:
    """Push the branch to origin."""
    if not has_remote(repo_path):
        raise RuntimeError("No git remote named 'origin' is configured.")
    subprocess.run(
        ["git", "push", "-u", "origin", branch],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True,
    )


def create_pull_request(repo: str, base: str, head: str, title: str, body: str) -> dict[str, Any]:
    """Create a GitHub PR with gh CLI, or explicitly opt into mock mode."""
    if os.environ.get("ALLOW_MOCK_PR") == "true":
        return {
            "url": f"https://github.com/{repo}/pull/mock",
            "number": 0,
            "title": title,
            "body": body,
        }

    result = subprocess.run(
        [
            "gh",
            "pr",
            "create",
            "--repo",
            repo,
            "--base",
            base,
            "--head",
            head,
            "--title",
            title,
            "--body",
            body,
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "Failed to create pull request with gh CLI.")

    url = result.stdout.strip().splitlines()[-1]
    return {
        "url": url,
        "number": 0,
        "title": title,
        "body": body,
    }


def generate_branch_name(task_id: str, task_title: str) -> str:
    """Generate a safe branch name from task info."""
    safe_title = re.sub(r"[^a-z0-9_-]+", "-", task_title.lower()).strip("-")
    safe_task_id = re.sub(r"[^a-z0-9_-]+", "-", task_id.lower()).strip("-")
    branch = f"feature/{safe_task_id}-{safe_title}".rstrip("-")
    return branch[:96].rstrip("-")


def safe_git_operation(repo_path: Path, operation: str, *args, **kwargs) -> tuple[bool, str]:
    """Wrap a git operation with error handling."""
    try:
        if operation == "check_repo":
            return is_git_repository(repo_path), ""
        if operation == "check_clean":
            return is_working_tree_clean(repo_path), ""
        if operation == "fetch":
            fetch_latest(repo_path, kwargs.get("base_branch", "main"))
            return True, ""
        if operation == "sync_base":
            sync_base_branch(repo_path, kwargs.get("base_branch", "main"))
            return True, ""
        if operation == "checkout":
            checkout_branch(repo_path, args[0], create=kwargs.get("create", False))
            return True, ""
        if operation == "commit":
            commit_hash = commit_changes(repo_path, args[0], kwargs.get("files", []))
            return True, commit_hash
        if operation == "push":
            push_branch(repo_path, args[0])
            return True, ""
        return False, f"Unknown operation: {operation}"
    except subprocess.CalledProcessError as error:
        return False, error.stderr or str(error)
    except Exception as error:
        return False, str(error)
