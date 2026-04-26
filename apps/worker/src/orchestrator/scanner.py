from __future__ import annotations

from pathlib import Path
from typing import Any


def scan_repository(repo_path: Path) -> dict[str, Any]:
    files = {path.name for path in repo_path.iterdir()} if repo_path.exists() else set()
    package_json = repo_path / "package.json"
    pyproject = repo_path / "pyproject.toml"

    stack: list[str] = []
    commands: list[str] = []
    if package_json.exists():
        stack.append("node")
        commands.append("npm test")
    if pyproject.exists() or (repo_path / "requirements.txt").exists():
        stack.append("python")
        commands.append("python -m unittest discover")

    return {
        "root": str(repo_path),
        "stack": stack or ["unknown"],
        "important_files": sorted(files.intersection({"README.md", "BACKLOG.md", "package.json", "pyproject.toml"})),
        "likely_commands": commands,
        "risk_areas": ["git operations", "external credentials", "agent-generated diffs"],
    }
