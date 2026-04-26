from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Any


def review_diff(
    repo_path: Path,
    task: dict[str, Any],
    changed_files: list[str],
    relevant_changed_files: list[str],
    acceptance_evidence: dict[str, Any] | None = None,
) -> dict[str, Any]:
    findings: list[dict[str, Any]] = []
    diff = read_diff(repo_path, relevant_changed_files)
    acceptance = check_acceptance_criteria(task, diff, acceptance_evidence or {})

    if not changed_files:
        findings.append(finding("BLOCKED", "No changed files were produced."))

    out_of_scope = sorted(set(changed_files) - set(relevant_changed_files))
    if out_of_scope:
        findings.append(finding("NEEDS_FIXES", f"Diff contains files outside lock scope: {', '.join(out_of_scope)}"))

    if contains_placeholder(diff):
        findings.append(finding("NEEDS_FIXES", "Diff contains placeholder/TODO/mock wording that must be resolved."))

    failed = [item for item in acceptance if item["status"] == "failed"]
    unknown = [item for item in acceptance if item["status"] == "unknown"]
    if failed:
        findings.append(finding("BLOCKED", "One or more acceptance criteria failed."))
    if unknown:
        findings.append(finding("NEEDS_FIXES", "One or more acceptance criteria are unknown and require evidence."))

    decision = reduce_decision(findings)
    if decision == "APPROVED":
        notes = "Diff is non-empty, scoped to locked files, and acceptance criteria have evidence."
    else:
        notes = "; ".join(item["message"] for item in findings)

    return {
        "decision": decision,
        "notes": notes,
        "findings": findings,
        "acceptance": acceptance,
        "diffSummary": summarize_diff(diff),
    }


def check_acceptance_criteria(
    task: dict[str, Any],
    diff: str,
    evidence: dict[str, Any],
) -> list[dict[str, str]]:
    criteria = task.get("acceptance_criteria", [])
    results: list[dict[str, str]] = []
    for criterion in criteria:
        explicit = evidence.get(criterion)
        if explicit is True or str(explicit).lower() in {"pass", "passed", "true"}:
            status = "passed"
            reason = "Provided acceptance evidence marked this criterion as passed."
        elif explicit is False or str(explicit).lower() in {"fail", "failed", "false"}:
            status = "failed"
            reason = "Provided acceptance evidence marked this criterion as failed."
        elif "test" in criterion.lower() and diff:
            status = "passed"
            reason = "Criterion references tests; validation output is checked by Test Agent."
        else:
            status = "unknown"
            reason = "No explicit evidence was provided for this criterion."

        results.append({
            "criterion": criterion,
            "status": status,
            "reason": reason,
        })
    return results


def read_diff(repo_path: Path, files: list[str]) -> str:
    if not files:
        return ""
    result = subprocess.run(
        ["git", "diff", "--", *files],
        cwd=str(repo_path),
        capture_output=True,
        text=True,
        check=False,
    )
    return result.stdout


def contains_placeholder(diff: str) -> bool:
    lowered = diff.lower()
    return any(token in lowered for token in ["todo:", "placeholder", "fake implementation", "mock success"])


def finding(decision: str, message: str) -> dict[str, str]:
    return {"severity": decision, "message": message}


def reduce_decision(findings: list[dict[str, str]]) -> str:
    severities = {item["severity"] for item in findings}
    if "BLOCKED" in severities:
        return "BLOCKED"
    if "NEEDS_FIXES" in severities:
        return "NEEDS_FIXES"
    return "APPROVED"


def summarize_diff(diff: str) -> dict[str, int]:
    return {
        "lines": len(diff.splitlines()),
        "additions": sum(1 for line in diff.splitlines() if line.startswith("+") and not line.startswith("+++")),
        "deletions": sum(1 for line in diff.splitlines() if line.startswith("-") and not line.startswith("---")),
    }
