from __future__ import annotations

from pathlib import Path
from typing import Any

from coder import CoderResult, apply_coder_operations


def apply_fixer_iteration(
    repo_path: Path,
    fixer_operations: list[Any],
    iteration: int,
    allowed_patterns: list[str],
) -> CoderResult:
    if iteration >= len(fixer_operations):
        raise RuntimeError("No fixer operations are available for this validation failure.")

    operations = fixer_operations[iteration]
    if not isinstance(operations, list):
        raise RuntimeError("Each fixer operation batch must be a list.")

    return apply_coder_operations(repo_path, operations, allowed_patterns)
