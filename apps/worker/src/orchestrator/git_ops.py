"""Git operations for the orchestrator worker."""
from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Dict, Any


def is_git_repository(repo_path: Path) -> bool:
    """Check if the given path is a git repository."""
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--is-inside-work-tree"],
            cwd=str(repo_path),
            capture_output=True,
            text=True,
            check=False
        )
        return result.returncode == 0
    except FileNotFoundError:
        return False


def is_working_tree_clean(repo_path: Path) -> bool:
    """Check if the working tree is clean (no uncommitted changes)."""
    result = subprocess.run(
        ["git", "status", "--porcelain"],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=False
    )
    return result.stdout.strip() == ""


def get_current_branch(repo_path: Path) -> str:
    """Get the current branch name."""
    result = subprocess.run(
        ["git", "branch", "--show-current"],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=False
    )
    return result.stdout.strip()


def fetch_latest(repo_path: Path, base_branch: str = "main") -> None:
    """Fetch latest changes from remote."""
    subprocess.run(
        ["git", "fetch", "origin", base_branch],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True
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
        check=True
    )


def commit_changes(repo_path: Path, message: str) -> str:
    """Stage all changes and commit. Returns the commit hash."""
    subprocess.run(
        ["git", "add", "."],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True
    )
    subprocess.run(
        ["git", "commit", "-m", message],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True
    )
    result = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True
    )
    return result.stdout.strip()


def push_branch(repo_path: Path, branch: str) -> None:
    """Push the branch to origin."""
    subprocess.run(
        ["git", "push", "-u", "origin", branch],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=True
    )


def create_pull_request(repo: str, base: str, head: str, title: str, body: str) -> Dict[str, Any]:
    """Create a GitHub PR using gh CLI. Returns the PR URL if successful."""
    # This is a placeholder — real implementation needs GitHub API or gh CLI
    # For now, return a mock response
    return {
        "url": f"https://github.com/{repo}/pull/123",
        "number": 123,
        "title": title,
        "body": body
    }


def generate_branch_name(task_id: str, task_title: str) -> str:
    """Generate a safe branch name from task info."""
    safe_title = "".join(
        c if c.isalnum() or c in "-_" else "-"
        for c in task_title.lower()
    ).strip("-")[:50]
    return f"feature/{task_id.lower()}-{safe_title}"


def safe_git_operation(repo_path: Path, operation: str, *args, **kwargs) -> tuple[bool, str]:
    """Wrap a git operation with error handling."""
    try:
        if operation == "check_repo":
            return is_git_repository(repo_path), ""
        elif operation == "check_clean":
            return is_working_tree_clean(repo_path), ""
        elif operation == "fetch":
            fetch_latest(repo_path, kwargs.get("base_branch", "main"))
            return True, ""
        elif operation == "checkout":
            checkout_branch(repo_path, args[0], create=kwargs.get("create", False))
            return True, ""
        elif operation == "commit":
            commit_hash = commit_changes(repo_path, args[0])
            return True, commit_hash
        elif operation == "push":
            push_branch(repo_path, args[0])
            return True, ""
        else:
            return False, f"Unknown operation: {operation}"
    except subprocess.CalledProcessError as e:
        return False, e.stderr or str(e)
    except Exception as e:
        return False, str(e)
