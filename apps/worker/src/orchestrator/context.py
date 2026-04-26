from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class CodeContext:
    files: list[str]
    missing_patterns: list[str]


def retrieve_code_context(repo_path: Path, patterns: list[str], max_files: int = 80) -> CodeContext:
    files: list[str] = []
    missing_patterns: list[str] = []

    for pattern in patterns:
        normalized = normalize_pattern(pattern)
        if not normalized:
            continue

        matches = sorted(match_pattern(repo_path, normalized))
        if not matches:
            missing_patterns.append(pattern)
            continue

        for match in matches:
            if len(files) >= max_files:
                break
            relative = match.relative_to(repo_path).as_posix()
            if relative not in files:
                files.append(relative)

    return CodeContext(files=files, missing_patterns=missing_patterns)


def normalize_pattern(pattern: str) -> str:
    normalized = pattern.replace("\\", "/").strip()
    if not normalized or normalized.startswith("/") or ".." in Path(normalized).parts:
        return ""
    return normalized


def match_pattern(repo_path: Path, pattern: str) -> list[Path]:
    has_glob = any(token in pattern for token in ["*", "?", "["])
    if has_glob:
        return [path for path in repo_path.glob(pattern) if path.is_file()]

    target = repo_path / pattern
    if target.is_file():
        return [target]
    if target.is_dir():
        return [path for path in sorted(target.iterdir()) if path.is_file()]
    return []
