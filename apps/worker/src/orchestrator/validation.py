from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any


def run_test_commands(repo_path: Path, commands: list[str]) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    for command in commands:
        result = subprocess.run(
            command,
            cwd=str(repo_path),
            shell=True,
            capture_output=True,
            text=True,
            check=False,
        )
        results.append(
            {
                "command": command,
                "exit_code": result.returncode,
                "passed": result.returncode == 0,
                "stdout": result.stdout[-4000:],
                "stderr": result.stderr[-4000:],
            }
        )

    return {
        "passed": all(item["passed"] for item in results),
        "results": results,
    }


def review_diff(changed_files: list[str], relevant_changed_files: list[str]) -> dict[str, Any]:
    if not changed_files:
        return {"decision": "BLOCKED", "notes": "No changed files were produced."}
    if sorted(changed_files) != sorted(relevant_changed_files):
        return {
            "decision": "NEEDS_FIXES",
            "notes": "Diff contains files outside the selected task lock scope.",
        }
    return {
        "decision": "APPROVED",
        "notes": "Diff is non-empty and limited to locked files.",
    }


def summarize_test_results(test_results: dict[str, Any]) -> list[str]:
    return [
        f"{item['command']}: {'passed' if item['passed'] else 'failed'}"
        for item in test_results.get("results", [])
    ]
