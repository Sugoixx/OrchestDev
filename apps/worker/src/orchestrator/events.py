from __future__ import annotations

import json
import sys
from typing import Any


def emit(event_type: str, message: str, patch: dict[str, Any] | None = None) -> None:
    payload: dict[str, Any] = {
        "type": event_type,
        "message": message,
    }
    if patch:
        payload["patch"] = patch
    print(json.dumps(payload, ensure_ascii=True), flush=True)


def fail(message: str, patch: dict[str, Any] | None = None, code: int = 1) -> None:
    emit("job_failed", message, patch)
    sys.exit(code)
