from __future__ import annotations

import fnmatch
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class CoderResult:
    changed_files: list[str]
    summary: str


def apply_coder_operations(
    repo_path: Path,
    operations: list[dict[str, Any]],
    allowed_patterns: list[str],
) -> CoderResult:
    if not operations:
        raise RuntimeError(
            "No coder operations supplied. Provide job payload field 'coderOperations' for this MVP coder path."
        )

    changed_files: list[str] = []
    summaries: list[str] = []

    for operation in operations:
        op_type = str(operation.get("type", "")).strip().lower()
        relative = normalize_relative_path(str(operation.get("file", "")))
        if not relative:
            raise RuntimeError("Coder operation is missing a safe relative file path.")
        if not is_allowed_file(relative, allowed_patterns):
            raise RuntimeError(f"Coder operation targets unlocked file: {relative}")

        target = repo_path / relative
        if op_type == "replace":
            old = require_text(operation, "old")
            new = require_text(operation, "new")
            text = read_existing(target)
            if old not in text:
                raise RuntimeError(f"Replace text was not found in {relative}.")
            target.write_text(text.replace(old, new, int(operation.get("count", 1))), encoding="utf-8")
        elif op_type == "append":
            content = require_text(operation, "content")
            text = target.read_text(encoding="utf-8") if target.exists() else ""
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text + content, encoding="utf-8")
        elif op_type == "prepend":
            content = require_text(operation, "content")
            text = target.read_text(encoding="utf-8") if target.exists() else ""
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content + text, encoding="utf-8")
        elif op_type == "write":
            content = require_text(operation, "content")
            if target.exists() and operation.get("overwrite") is not True:
                raise RuntimeError(f"Refusing to overwrite existing file without overwrite=true: {relative}")
            if not target.exists() and operation.get("allowCreate") is not True:
                raise RuntimeError(f"Refusing to create new file without allowCreate=true: {relative}")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8")
        else:
            raise RuntimeError(f"Unsupported coder operation type: {op_type or '<empty>'}")

        if relative not in changed_files:
            changed_files.append(relative)
        summaries.append(f"{op_type} {relative}")

    return CoderResult(changed_files=changed_files, summary="; ".join(summaries))


def normalize_relative_path(value: str) -> str:
    normalized = value.replace("\\", "/").strip()
    parts = Path(normalized).parts
    if not normalized or normalized.startswith("/") or ".." in parts:
        return ""
    return normalized


def is_allowed_file(relative: str, allowed_patterns: list[str]) -> bool:
    normalized_patterns = [pattern.replace("\\", "/") for pattern in allowed_patterns]
    return any(fnmatch.fnmatch(relative, pattern) for pattern in normalized_patterns)


def require_text(operation: dict[str, Any], key: str) -> str:
    value = operation.get(key)
    if not isinstance(value, str):
        raise RuntimeError(f"Coder operation field '{key}' must be a string.")
    return value


def read_existing(path: Path) -> str:
    if not path.exists():
        raise RuntimeError(f"Cannot replace text in missing file: {path}")
    return path.read_text(encoding="utf-8")
