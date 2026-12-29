from __future__ import annotations

import time
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.services.analysis_service import create_repository, package_counts, package_names, run_analysis
from app.store import store


class PackageTests(unittest.TestCase):
    def test_files_belong_to_the_closest_folder_with_a_manifest(self) -> None:
        expected = {
            "README.md": ".",
            "tools/a/run.py": "tools",
            "packages/ui/package.json": "packages/ui",
            "packages/ui/src/index.ts": "packages/ui",
            "packages/ui/demo/pyproject.toml": "packages/ui/demo",
            "packages/ui/demo/main.py": "packages/ui/demo",
            "packages/uikit/index.ts": "packages",
        }
        nodes = [{"id": path, "data": {"path": path, "name": path.rpartition("/")[2]}} for path in expected]
        self.assertEqual(package_names(nodes), expected)
        self.assertEqual(
            package_counts(nodes), {".": 1, "tools": 1, "packages/ui": 2, "packages/ui/demo": 2, "packages": 1}
        )


class ProjectTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(settings, "storage_dir", Path(folder)))
        self.enterContext(patch.object(settings, "database_url", ""))
        root = Path(folder) / "sample" / "extracted"
        (root / "api").mkdir(parents=True)
        (root / "api" / "main.py").write_text("value = 1\n")
        (root / "README.md").write_text("# Sample\n")
        self.repo_id = create_repository("sample", root)["id"]
        self.addCleanup(store.delete, self.repo_id)
        self.path = f"/api/repositories/{self.repo_id}"

    def test_the_package_list_and_the_file_graph_agree(self) -> None:
        run_analysis(self.repo_id)
        client = TestClient(app)
        counts = client.get(f"{self.path}/packages").json()
        packages = client.get(f"{self.path}/graph").json()["packages"]
        self.assertEqual(counts, {"api": 1, ".": 1})
        self.assertEqual(sorted(packages.values()), sorted(counts))

        # Projects analyzed before the counts were stored.
        store.update(self.repo_id, package_counts=None)
        self.assertEqual(client.get(f"{self.path}/packages").json(), counts)

    def test_a_project_can_be_saved_and_removed_from_saved(self) -> None:
        run_analysis(self.repo_id)
        client = TestClient(app)
        for saved in (True, False):
            response = client.put(f"{self.path}/saved", params={"saved": saved})
            self.assertEqual(response.json(), {"saved": saved})
            self.assertIs(client.get(self.path).json()["saved"], saved)

    def test_an_interrupted_analysis_finishes_after_a_restart(self) -> None:
        store.update(self.repo_id, status="analyzing", stage="detecting_imports")
        with TestClient(app) as client:
            for _ in range(100):
                status = client.get(self.path).json()["status"]
                if status == "ready":
                    break
                time.sleep(0.05)
        self.assertEqual(status, "ready")


if __name__ == "__main__":
    unittest.main()
