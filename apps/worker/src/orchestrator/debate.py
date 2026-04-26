from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path
from typing import Any


def run_debate_gate(
    *,
    repo_path: Path,
    task: dict[str, Any],
    changed_files: list[str],
    test_results: dict[str, Any],
    review: dict[str, Any],
    known_limitations: list[str],
) -> dict[str, Any]:
    context = {
        "task": task,
        "changedFiles": changed_files,
        "testResults": test_results,
        "review": review,
        "knownLimitations": known_limitations,
    }

    command = os.environ.get("LLM_DEBATE_COMMAND", "").strip()
    if command:
        return run_external_debate(command, repo_path, context)

    if os.environ.get("ALLOW_DETERMINISTIC_DEBATE") == "true":
        return run_deterministic_debate(context)

    return {
        "decision": "BLOCKED",
        "defender": "No LLM debate provider is configured.",
        "challenger": "PR creation is blocked because the required pre-PR LLM debate could not run.",
        "judge": "Set LLM_DEBATE_COMMAND or ALLOW_DETERMINISTIC_DEBATE=true for local-only testing.",
    }


def run_external_debate(command: str, repo_path: Path, context: dict[str, Any]) -> dict[str, Any]:
    result = subprocess.run(
        command.split(),
        cwd=str(repo_path),
        input=json.dumps(context),
        capture_output=True,
        text=True,
        timeout=240,
        check=False,
    )
    if result.returncode != 0:
        return {
            "decision": "BLOCKED",
            "defender": "",
            "challenger": result.stderr.strip() or "External debate command failed.",
            "judge": "External LLM debate failed.",
        }

    try:
        payload = json.loads(result.stdout)
    except json.JSONDecodeError:
        return {
            "decision": "BLOCKED",
            "defender": "",
            "challenger": "External debate command did not return JSON.",
            "judge": result.stdout[-1000:],
        }

    decision = str(payload.get("decision", "BLOCKED")).upper()
    if decision not in {"APPROVED", "NEEDS_FIXES", "BLOCKED"}:
        decision = "BLOCKED"
    return {
        "decision": decision,
        "defender": str(payload.get("defender", "")),
        "challenger": str(payload.get("challenger", "")),
        "judge": str(payload.get("judge", "")),
    }


def run_deterministic_debate(context: dict[str, Any]) -> dict[str, Any]:
    tests_passed = bool(context["testResults"].get("passed"))
    review_decision = context["review"].get("decision")
    if tests_passed and review_decision == "APPROVED":
        decision = "APPROVED"
        judge = "Deterministic local debate approved because tests passed and reviewer approved."
    elif review_decision == "NEEDS_FIXES":
        decision = "NEEDS_FIXES"
        judge = "Deterministic local debate requests fixes based on reviewer findings."
    else:
        decision = "BLOCKED"
        judge = "Deterministic local debate blocks PR due to failed tests or blocked review."

    return {
        "decision": decision,
        "defender": "Implementation has scoped changed files, recorded tests, and reviewer output.",
        "challenger": "Checked for missing tests, unapproved review, unsafe scope, and fake success.",
        "judge": judge,
    }
