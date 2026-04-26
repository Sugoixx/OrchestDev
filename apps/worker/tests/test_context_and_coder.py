import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "orchestrator"))

from coder import apply_coder_operations
from context import retrieve_code_context


class ContextAndCoderTest(unittest.TestCase):
    def test_retrieves_declared_globs_without_loading_everything(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "src").mkdir()
            (root / "src" / "a.py").write_text("a", encoding="utf-8")
            (root / "src" / "b.py").write_text("b", encoding="utf-8")
            (root / "README.md").write_text("readme", encoding="utf-8")

            context = retrieve_code_context(root, ["src/*.py"])

            self.assertEqual(context.files, ["src/a.py", "src/b.py"])
            self.assertEqual(context.missing_patterns, [])

    def test_coder_applies_only_locked_operations(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "src").mkdir()
            target = root / "src" / "app.py"
            target.write_text("hello = 'world'\n", encoding="utf-8")

            result = apply_coder_operations(
                root,
                [{"type": "replace", "file": "src/app.py", "old": "world", "new": "agent"}],
                ["src/*.py"],
            )

            self.assertEqual(result.changed_files, ["src/app.py"])
            self.assertIn("agent", target.read_text(encoding="utf-8"))

    def test_coder_rejects_unlocked_file(self):
        with TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "README.md").write_text("hello\n", encoding="utf-8")

            with self.assertRaises(RuntimeError):
                apply_coder_operations(
                    root,
                    [{"type": "append", "file": "README.md", "content": "world\n"}],
                    ["src/*.py"],
                )


if __name__ == "__main__":
    unittest.main()
