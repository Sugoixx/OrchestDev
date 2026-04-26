from __future__ import annotations

from typing import Any


def build_final_report(
    *,
    status: str,
    task: dict[str, Any],
    branch: str,
    changed_files: list[str],
    tests: list[str],
    review: dict[str, Any],
    commit: str | None,
    pr_url: str | None,
    notes: list[str],
) -> str:
    return "\n".join(
        [
            "STATUS:",
            status,
            "",
            "TASK:",
            f"{task.get('id')}: {task.get('title')}",
            "",
            "BRANCH:",
            branch,
            "",
            "CHANGED_FILES:",
            *list_lines(changed_files),
            "",
            "TESTS:",
            *(tests or ["not run"]),
            "",
            "REVIEW:",
            str(review.get("decision", "blocked")).lower(),
            "",
            "COMMIT:",
            commit or "not created",
            "",
            "PR:",
            pr_url or "not created",
            "",
            "NOTES:",
            *list_lines(notes),
        ]
    )


def list_lines(values: list[str]) -> list[str]:
    return [f"- {value}" for value in values] if values else ["- none"]
