from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class OrchestratorState:
    repo_url: str = ""
    branch_base: str = "main"
    current_branch: str = ""
    trigger: str = ""
    backlog_raw: str = ""
    tasks: list[dict[str, Any]] = field(default_factory=list)
    selected_task: dict[str, Any] | None = None
    repo_summary: dict[str, Any] | None = None
    execution_plan: dict[str, Any] | None = None
    relevant_files: list[str] = field(default_factory=list)
    file_locks: dict[str, str] = field(default_factory=dict)
    changed_files: list[str] = field(default_factory=list)
    test_commands: list[str] = field(default_factory=list)
    test_results: dict[str, Any] | None = None
    review_result: dict[str, Any] | None = None
    fix_iterations: int = 0
    max_fix_iterations: int = 3
    status: str = "idle"
    errors: list[str] = field(default_factory=list)
    pr_url: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "repo_url": self.repo_url,
            "branch_base": self.branch_base,
            "current_branch": self.current_branch,
            "trigger": self.trigger,
            "backlog_raw": self.backlog_raw,
            "tasks": self.tasks,
            "selected_task": self.selected_task,
            "repo_summary": self.repo_summary,
            "execution_plan": self.execution_plan,
            "relevant_files": self.relevant_files,
            "file_locks": self.file_locks,
            "changed_files": self.changed_files,
            "test_commands": self.test_commands,
            "test_results": self.test_results,
            "review_result": self.review_result,
            "fix_iterations": self.fix_iterations,
            "max_fix_iterations": self.max_fix_iterations,
            "status": self.status,
            "errors": self.errors,
            "pr_url": self.pr_url,
        }
