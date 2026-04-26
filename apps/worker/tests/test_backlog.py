import unittest
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "orchestrator"))

from backlog import ensure_active_backlog, parse_backlog, select_next_task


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

    def test_promotes_next_backlog_when_active_missing(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            next_backlog = root / "BACKLOG_01_MVP1.md"
            next_backlog.write_text("""
# BACKLOG 01

### TASK-MVP1-001: First MVP task
priority: high
risk: low
status: TODO
description:
Do the first MVP task.

acceptance_criteria:
- It works

files:
- src/*
""", encoding="utf-8")

            active = ensure_active_backlog(root / "BACKLOG.md")

            self.assertEqual(active.path.name, "BACKLOG.md")
            self.assertEqual(active.promoted_from.name, "BACKLOG_01_MVP1.md")
            self.assertTrue((root / "BACKLOG.md").exists())
            self.assertFalse(next_backlog.exists())

    def test_archives_completed_active_backlog_and_promotes_next(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "BACKLOG.md").write_text("""
# BACKLOG

### TASK-001: Finished task
priority: high
risk: low
status: COMPLETED
description:
Already done.

acceptance_criteria:
- It works

files:
- src/*
""", encoding="utf-8")
            (root / "BACKLOG_02_NEXT.md").write_text("""
# BACKLOG 02

### TASK-MVP2-001: Next task
priority: medium
risk: low
status: TODO
description:
Do the next task.

acceptance_criteria:
- It works

files:
- next/*
""", encoding="utf-8")

            active = ensure_active_backlog(root / "BACKLOG.md")

            self.assertEqual(active.archived_to.name, "BACKLOG.finished.md")
            self.assertEqual(active.promoted_from.name, "BACKLOG_02_NEXT.md")
            self.assertTrue((root / "BACKLOG.finished.md").exists())
            self.assertEqual(active.tasks[0]["id"], "TASK-MVP2-001")

    def test_does_not_archive_completed_active_without_next_backlog(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            active_path = root / "BACKLOG.md"
            active_path.write_text("""
# BACKLOG

### TASK-001: Finished task
priority: high
risk: low
status: COMPLETED
description:
Already done.

acceptance_criteria:
- It works

files:
- src/*
""", encoding="utf-8")

            with self.assertRaises(FileNotFoundError):
                ensure_active_backlog(active_path)

            self.assertTrue(active_path.exists())
            self.assertFalse((root / "BACKLOG.finished.md").exists())

    def test_skips_completed_numbered_backlogs_when_promoting(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "BACKLOG.md").write_text("""
# BACKLOG

### TASK-001: Finished task
priority: high
risk: low
status: DONE
description:
Already done.

acceptance_criteria:
- It works

files:
- src/*
""", encoding="utf-8")
            (root / "BACKLOG_00_FOUNDATION.md").write_text("""
# BACKLOG 00

### TASK-FND-001: Foundation task
priority: high
risk: low
status: COMPLETED
description:
Already done.

acceptance_criteria:
- It works

files:
- foundation/*
""", encoding="utf-8")
            (root / "BACKLOG_02_MVP2.md").write_text("""
# BACKLOG 02

### TASK-MVP2-001: Next actionable task
priority: high
risk: low
status: TODO
description:
Do the next task.

acceptance_criteria:
- It works

files:
- next/*
""", encoding="utf-8")

            active = ensure_active_backlog(root / "BACKLOG.md")

            self.assertEqual(active.promoted_from.name, "BACKLOG_02_MVP2.md")
            self.assertTrue((root / "BACKLOG_00_FOUNDATION.md").exists())


if __name__ == "__main__":
    unittest.main()
