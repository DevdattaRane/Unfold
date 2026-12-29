from __future__ import annotations

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import sessions
from app.config import settings
from app.main import app
from app.services.analysis_service import create_repository, run_analysis
from app.store import store


OLD = {
    "app/main.py": "from app import service, old\n",
    "app/service.py": "value = 1\n",
    "app/old.py": "value = 1\n",
    "app/optional.py": "try:\n    import extra\nexcept ImportError:\n    pass\n",
    "app/broken.py": "def (\n",
    "README.md": "# One\n",
}
NEW = {
    "app/main.py": "from app import service, fresh\n",
    "app/service.py": "value = 1\n",
    "app/fresh.py": "from app import service\n",
    "app/optional.py": OLD["app/optional.py"],
    "app/broken.py": "from app import service\n",
    "extra.py": "value = 1\n",
    "README.md": "# Two\n",
}


class ComparisonTests(unittest.TestCase):
    database_url = ""

    def prepare_database(self) -> None:
        """The PostgreSQL tests create the tables here."""

    def setUp(self) -> None:
        self.folder = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.object(settings, "storage_dir", self.folder))
        self.enterContext(patch.object(settings, "database_url", self.database_url))
        self.prepare_database()
        self.client = TestClient(app)
        self.client.cookies.set(sessions.GUEST_COOKIE, "tester")

    def project(self, name: str, files: dict[str, str], account: str | None = None) -> str:
        root = self.folder / name / "extracted"
        for path, text in files.items():
            (root / path).parent.mkdir(parents=True, exist_ok=True)
            (root / path).write_text(text)
        repo_id = create_repository(name, root, account_id=account, guest_id=None if account else sessions.key_of("tester"))["id"]
        self.addCleanup(store.delete, repo_id)
        run_analysis(repo_id)
        return repo_id

    def compare(self, head: str, base: str):
        return self.client.get(f"/api/repositories/{head}/compare", params={"base": base})

    def test_files_and_imports_with_the_reason(self) -> None:
        old, new = self.project("old", OLD), self.project("new", NEW)
        result = self.compare(new, old).json()
        paths = lambda items: [item["path"] for item in items]
        self.assertEqual(paths(result["files"]["added"]), ["app/fresh.py", "extra.py"])
        self.assertEqual(paths(result["files"]["removed"]), ["app/old.py"])
        # The two README files have the same size, so only the text tells them apart.
        self.assertEqual(paths(result["files"]["changed"]), ["README.md", "app/broken.py", "app/main.py"])
        self.assertEqual((result["files"]["unchanged"], result["files"]["unknown"]), (2, 0))
        imports = lambda name: {(item["from"]["path"], item["to"]["path"]): item["reason"] for item in result["imports"][name]}
        self.assertEqual(imports("added"), {
            ("app/main.py", "app/fresh.py"): "text",
            ("app/fresh.py", "app/service.py"): "file",
            ("app/optional.py", "extra.py"): "target",
            ("app/broken.py", "app/service.py"): "unreadable",
        })
        self.assertEqual(imports("removed"), {("app/main.py", "app/old.py"): "text"})
        self.assertEqual(result["imports"]["unchanged"], 1)
        # Each one can be opened at its line, in the version that has it.
        self.assertTrue(all(item["evidence"]["line"] > 0 for item in result["imports"]["added"] + result["imports"]["removed"]))
        self.assertIn({"name": "app", "added": 1, "removed": 1, "changed": 2, "imports_added": 4, "imports_removed": 1}, result["folders"])
        self.assertEqual(result["base"]["name"], "old")

    def test_a_difference_of_the_analysis_is_not_called_a_change_of_the_code(self) -> None:
        old, new = self.project("old", OLD), self.project("new", OLD)
        analysis = store.get(old)["analysis"]
        store.update(old, analysis={**analysis, "graph": {**analysis["graph"], "edges": []}})
        result = self.compare(new, old).json()
        self.assertEqual({item["reason"] for item in result["imports"]["added"]}, {"analysis"})
        self.assertEqual(result["files"]["changed"], [])

    def test_projects_from_before_the_fingerprints(self) -> None:
        old, new = self.project("old", OLD), self.project("new", NEW)
        analysis = store.get(old)["analysis"]
        store.update(old, analysis={**analysis, "raw_files": [{**file, "text_hash": None} for file in analysis["raw_files"]]})
        files = self.compare(new, old).json()["files"]
        self.assertNotIn("README.md", [item["path"] for item in files["changed"]])
        self.assertEqual(files["unknown"], 3)

    def test_the_other_version_needs_access_too(self) -> None:
        mine, private = self.project("mine", NEW), self.project("private", OLD, account="github:1")
        self.assertEqual(self.compare(mine, private).status_code, 404)
        self.assertEqual(self.compare(private, mine).status_code, 404)
        value = sessions.issue("github:1", "Tester", "example")
        self.addCleanup(sessions.revoke, value)
        self.client.cookies.set(sessions.COOKIE, value)
        self.assertEqual(self.compare(private, mine).status_code, 404)
        self.assertEqual(self.compare(private, private).status_code, 400)

    def test_fingerprints_stay_on_the_server(self) -> None:
        old, new = self.project("old", OLD), self.project("new", NEW)
        secret = next(file["text_hash"] for file in store.get(new)["analysis"]["raw_files"] if file["path"] == "app/main.py")
        for path in ("", "/files", "/graph", "/analysis", f"/compare?base={old}"):
            self.assertNotIn(secret, json.dumps(self.client.get(f"/api/repositories/{new}{path}").json()), path)
