from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from app.analyzers.graph_builder import build_analysis
from app.analyzers.scanner import scan_repository


def analyze(sources: dict[str, str]) -> dict:
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        for name, content in sources.items():
            (root / name).write_text(content, encoding="utf-8")
        scanned = scan_repository(root)
        return build_analysis(scanned["files"], scanned["tree"], root)


class OddFileTests(unittest.TestCase):
    def test_a_file_the_parser_cannot_handle_does_not_fail_the_analysis(self) -> None:
        with self.assertLogs("app.analyzers.graph_builder", level="ERROR"):
            analysis = analyze(
                {
                    "huge.py": "total = " + " + ".join(["1"] * 5000),
                    "a.py": "import b\n",
                    "b.py": "value = 1\n",
                }
            )

        files = {file["path"]: file for file in analysis["files"]}
        self.assertIn("could not be analyzed", files["huge.py"]["parse_error"])
        self.assertIsNone(files["a.py"]["parse_error"])
        self.assertEqual(files["a.py"]["internal_dependencies"], ["b.py"])

    def test_unexpected_package_json_shapes_do_not_fail_the_analysis(self) -> None:
        for content in ("[]", '"text"', "null", '{"scripts": ["build"]}', "[" * 100_000):
            with self.subTest(content=content[:30]):
                analysis = analyze({"package.json": content, "a.py": "value = 1\n"})
                self.assertEqual(len(analysis["files"]), 2)


if __name__ == "__main__":
    unittest.main()
