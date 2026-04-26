from __future__ import annotations

import subprocess
import time
import shlex
from pathlib import Path
from typing import Any

DEFAULT_ALLOWED_COMMANDS = {"npm", "pnpm", "yarn", "python", "py", "pytest"}
DISALLOWED_SHELL_TOKENS = {";", "&&", "||", "|", ">", "<", "`", "$("}


def run_test_commands(
    repo_path: Path,
    commands: list[str],
    timeout_seconds: int = 120,
    allowed_commands: set[str] | None = None,
) -> dict[str, Any]:
    allowed = allowed_commands or DEFAULT_ALLOWED_COMMANDS
    results: list[dict[str, Any]] = []
    for command in commands:
        started = time.monotonic()
        validation_error = validate_command(command, allowed)
        if validation_error:
            results.append({
                "command": command,
                "exit_code": None,
                "passed": False,
                "duration_ms": 0,
                "timed_out": False,
                "stdout": "",
                "stderr": validation_error,
            })
            continue

        try:
            result = subprocess.run(
                split_command(command),
                cwd=str(repo_path),
                shell=False,
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
                check=False,
            )
            duration_ms = int((time.monotonic() - started) * 1000)
            results.append(
                {
                    "command": command,
                    "exit_code": result.returncode,
                    "passed": result.returncode == 0,
                    "duration_ms": duration_ms,
                    "timed_out": False,
                    "stdout": result.stdout[-4000:],
                    "stderr": result.stderr[-4000:],
                }
            )
        except subprocess.TimeoutExpired as error:
            duration_ms = int((time.monotonic() - started) * 1000)
            results.append({
                "command": command,
                "exit_code": None,
                "passed": False,
                "duration_ms": duration_ms,
                "timed_out": True,
                "stdout": (error.stdout or "")[-4000:] if isinstance(error.stdout, str) else "",
                "stderr": f"Command timed out after {timeout_seconds}s.",
            })

    return {
        "passed": all(item["passed"] for item in results),
        "results": results,
    }


def summarize_test_results(test_results: dict[str, Any]) -> list[str]:
    return [
        (
            f"{item['command']}: {'passed' if item['passed'] else 'failed'}"
            f" ({item.get('duration_ms', 0)}ms)"
        )
        for item in test_results.get("results", [])
    ]


def validate_command(command: str, allowed_commands: set[str]) -> str | None:
    stripped = command.strip()
    if not stripped:
        return "Empty command is not allowed."
    if any(token in stripped for token in DISALLOWED_SHELL_TOKENS):
        return f"Command contains a disallowed shell token: {command}"
    parts = split_command(stripped)
    if not parts:
        return "Command could not be parsed."
    executable = Path(parts[0]).name.lower()
    if executable.endswith(".cmd") or executable.endswith(".exe"):
        executable = executable.rsplit(".", 1)[0]
    if executable not in allowed_commands:
        return f"Command executable is not in allowlist: {parts[0]}"
    return None


def split_command(command: str) -> list[str]:
    return shlex.split(command, posix=False)
