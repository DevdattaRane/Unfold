from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from app.analyzers.graph_builder import build_analysis
from app.analyzers.scanner import scan_repository
from app.analyzers.syllabus import build_syllabus

FILES = {
    "README.md": "# Shop\n\nA small shop that sells tea to people.\n",
    "requirements.txt": "sqlalchemy\n",
    "app/main.py": "from app.orders import place\n\nif __name__ == '__main__':\n    place()\n",
    "app/orders.py": "from core.db import save\n\ndef place():\n    save()\n\ndef again():\n    save()\n",
    "core/db.py": "import sqlalchemy\nfrom core.log import note\n\ndef save():\n    note()\n",
    "core/log.py": "def note():\n    pass\n",
    "tests/test_orders.py": "from core.db import save\nfrom app.orders import place\n\ndef test_it():\n    save()\n    place()\n",
}


def steps_of(files: dict[str, str]) -> dict[str, dict]:
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        for name, text in files.items():
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)
        scanned = scan_repository(root)
        return {step["id"]: step for step in build_syllabus(build_analysis(scanned["files"], scanned["tree"], root))}


class SyllabusTests(unittest.TestCase):
    def test_steps_come_from_the_project(self) -> None:
        steps = steps_of(FILES)
        self.assertEqual([item["path"] for item in steps["purpose"]["files"]], ["README.md", "requirements.txt"])
        self.assertIn("sells tea", steps["purpose"]["explanation"])
        self.assertEqual(steps["entry"]["files"][0]["path"], "app/main.py")
        # Only files with connections offer to show them.
        self.assertEqual([item["connected"] for item in steps["purpose"]["files"]], [False, False])
        self.assertTrue(steps["entry"]["files"][0]["connected"])
        route = steps["route"]["relations"]
        self.assertTrue(all(link["evidence"]["line"] > 0 for link in route))
        self.assertEqual([link["from"]["path"] for link in route], ["app/main.py", "app/orders.py", "core/db.py"])
        self.assertEqual(route[-1]["to"]["path"], "core/log.py")
        self.assertEqual((steps["route"]["action"]["from"], steps["route"]["action"]["to"]), (route[0]["from"]["id"], route[-1]["to"]["id"]))
        self.assertEqual(steps["functions"]["files"][0]["line"], 4)
        self.assertIn("save is called by", steps["functions"]["files"][0]["note"])
        self.assertIn("sqlalchemy", steps["data"]["files"][0]["note"])
        self.assertTrue(any("app/ imports from core/" in link["note"] for link in steps["connections"]["relations"]))

    def test_impact_counts_files_that_are_reached_through_others(self) -> None:
        impact = {item["path"]: item["note"] for item in steps_of(FILES)["impact"]["files"]}
        self.assertEqual(impact["core/db.py"], "Imported by 2 files. 3 files could be affected in total")

    def test_steps_without_evidence_are_left_out(self) -> None:
        self.assertEqual(list(steps_of({"notes.txt": "hello"})), [])

    def test_a_circle_of_imports_ends(self) -> None:
        steps = steps_of({"a.py": "import b\n", "b.py": "import c\n", "c.py": "import a\n"})
        self.assertEqual(len(steps["route"]["relations"]), 2)


if __name__ == "__main__":
    unittest.main()
