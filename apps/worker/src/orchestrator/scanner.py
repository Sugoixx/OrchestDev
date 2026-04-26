from __future__ import annotations

from pathlib import Path
from typing import Any
import json


def scan_repository(repo_path: Path) -> dict[str, Any]:
    files = {path.name for path in repo_path.iterdir()} if repo_path.exists() else set()

    stack: list[str] = []
    commands: list[str] = detect_test_commands(repo_path)
    if (repo_path / "package.json").exists():
        stack.append("node")
    if (
        (repo_path / "pyproject.toml").exists()
        or (repo_path / "requirements.txt").exists()
        or (repo_path / "pytest.ini").exists()
    ):
        stack.append("python")

    return {
        "root": str(repo_path),
        "stack": stack or ["unknown"],
        "important_files": sorted(files.intersection({"README.md", "BACKLOG.md", "package.json", "pyproject.toml"})),
        "likely_commands": commands,
        "risk_areas": ["git operations", "external credentials", "agent-generated diffs"],
    }


def detect_test_commands(repo_path: Path) -> list[str]:
    commands: list[str] = []
    package_json = repo_path / "package.json"
    if package_json.exists():
        package_manager = detect_package_manager(repo_path)
        scripts = read_package_scripts(package_json)
        for script in ["lint", "test", "build", "ci:backend", "ci:frontend"]:
            if script in scripts:
                commands.append(f"{package_manager} run {script}")

    if (repo_path / "pytest.ini").exists() or (repo_path / "pyproject.toml").exists():
        commands.append("python -m pytest")
    elif (repo_path / "requirements.txt").exists() or (repo_path / "apps" / "worker" / "tests").exists():
        commands.append("python -m unittest discover apps/worker/tests")

    return dedupe(commands)


def detect_package_manager(repo_path: Path) -> str:
    if (repo_path / "pnpm-lock.yaml").exists():
        return "pnpm"
    if (repo_path / "yarn.lock").exists():
        return "yarn"
    return "npm"


def read_package_scripts(package_json: Path) -> dict[str, str]:
    try:
        data = json.loads(package_json.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    scripts = data.get("scripts", {})
    return scripts if isinstance(scripts, dict) else {}


def dedupe(values: list[str]) -> list[str]:
    result: list[str] = []
    for value in values:
        if value not in result:
            result.append(value)
    return result
