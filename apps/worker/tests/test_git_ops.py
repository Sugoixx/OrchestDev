import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "orchestrator"))

from git_ops import filter_relevant_files, generate_branch_name


class GitOpsTest(unittest.TestCase):
    def test_generate_branch_name_sanitizes_title(self):
        branch = generate_branch_name("TASK-MVP1-006", "Generate safe task branch names!!!")

        self.assertEqual(branch, "feature/task-mvp1-006-generate-safe-task-branch-names")

    def test_filter_relevant_files_limits_commit_scope(self):
        changed = [
            "apps/backend/src/services/worker-runner.ts",
            "apps/frontend/src/main.tsx",
            "README.md",
        ]
        relevant = filter_relevant_files(changed, ["apps/backend/src/services/*"])

        self.assertEqual(relevant, ["apps/backend/src/services/worker-runner.ts"])


if __name__ == "__main__":
    unittest.main()
