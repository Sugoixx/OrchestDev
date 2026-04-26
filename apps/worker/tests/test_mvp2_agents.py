import os
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "orchestrator"))

from debate import run_debate_gate
from reviewer import review_diff
from scanner import detect_test_commands
from validation import run_test_commands


class Mvp2AgentsTest(unittest.TestCase):
    def test_detects_node_and_worker_test_commands(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "package.json").write_text(
                '{"scripts":{"test":"echo ok","build":"echo build","ci:frontend":"echo ui"}}',
                encoding="utf-8",
            )
            (root / "apps" / "worker" / "tests").mkdir(parents=True)

            commands = detect_test_commands(root)

            self.assertIn("npm run test", commands)
            self.assertIn("npm run build", commands)
            self.assertIn("npm run ci:frontend", commands)
            self.assertIn("python -m unittest discover apps/worker/tests", commands)

    def test_test_agent_blocks_disallowed_commands(self):
        with TemporaryDirectory() as temp_dir:
            result = run_test_commands(Path(temp_dir), ["git status"])

            self.assertFalse(result["passed"])
            self.assertIn("allowlist", result["results"][0]["stderr"])

    def test_reviewer_requires_acceptance_evidence(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            subprocess.run(["git", "init"], cwd=root, check=True, capture_output=True)
            subprocess.run(["git", "config", "user.email", "test@example.com"], cwd=root, check=True, capture_output=True)
            subprocess.run(["git", "config", "user.name", "Test"], cwd=root, check=True, capture_output=True)
            target = root / "file.txt"
            target.write_text("before\n", encoding="utf-8")
            subprocess.run(["git", "add", "file.txt"], cwd=root, check=True, capture_output=True)
            subprocess.run(["git", "commit", "-m", "init"], cwd=root, check=True, capture_output=True)
            target.write_text("after\n", encoding="utf-8")

            task = {"acceptance_criteria": ["Feature works"]}
            review = review_diff(root, task, ["file.txt"], ["file.txt"], {})

            self.assertEqual(review["decision"], "NEEDS_FIXES")
            self.assertEqual(review["acceptance"][0]["status"], "unknown")

            review = review_diff(root, task, ["file.txt"], ["file.txt"], {"Feature works": True})
            self.assertEqual(review["decision"], "APPROVED")

    def test_debate_blocks_without_provider_and_can_run_deterministic_mode(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            context = {
                "repo_path": root,
                "task": {"id": "TASK-1", "title": "Task"},
                "changed_files": ["file.txt"],
                "test_results": {"passed": True, "results": []},
                "review": {"decision": "APPROVED"},
                "known_limitations": [],
            }

            os.environ.pop("ALLOW_DETERMINISTIC_DEBATE", None)
            blocked = run_debate_gate(**context)
            self.assertEqual(blocked["decision"], "BLOCKED")

            os.environ["ALLOW_DETERMINISTIC_DEBATE"] = "true"
            approved = run_debate_gate(**context)
            self.assertEqual(approved["decision"], "APPROVED")
            os.environ.pop("ALLOW_DETERMINISTIC_DEBATE", None)


if __name__ == "__main__":
    unittest.main()
