import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "orchestrator"))

from backlog import parse_backlog, select_next_task


class BacklogParserTest(unittest.TestCase):
    def test_selects_actionable_lowest_risk_task(self):
        markdown = """
# BACKLOG

## TODO

### TASK-001: Risky task
priority: high
risk: high
status: TODO
description:
Do a risky thing.

acceptance_criteria:
- It works

files:
- src/*

### TASK-002: Safe task
priority: medium
risk: low
status: TODO
description:
Do a safe thing.

acceptance_criteria:
- It works

files:
- docs/*
"""
        tasks = parse_backlog(markdown)
        selected = select_next_task(tasks)

        self.assertEqual(selected["id"], "TASK-002")

    def test_marks_vague_task_non_actionable(self):
        markdown = """
### TASK-003: Vague task
status: TODO
risk: low
"""
        [task] = parse_backlog(markdown)

        self.assertFalse(task["actionable"])
        self.assertEqual(task["needs_human_reason"], "Task has no description.")

    def test_parses_scoped_task_ids(self):
        markdown = """
### TASK-MVP1-001: Scoped task
priority: high
risk: medium
status: TODO
description:
Do a scoped thing.

acceptance_criteria:
- It works

files:
- src/*
"""
        [task] = parse_backlog(markdown)

        self.assertEqual(task["id"], "TASK-MVP1-001")
        self.assertTrue(task["actionable"])


if __name__ == "__main__":
    unittest.main()
