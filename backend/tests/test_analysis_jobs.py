from __future__ import annotations

import unittest
import zipfile
from contextlib import nullcontext
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import sessions
from app.config import settings
from app.main import app
from app.services import analysis_service
from app.services.analysis_service import create_repository, run_analysis
from app.store import store


class AnalysisJobTests(unittest.TestCase):
    database_url = ""
    def setUp(self) -> None:
        folder = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(settings, "storage_dir", Path(folder)))
        self.enterContext(patch.object(settings, "database_url", self.database_url))
        self.root = Path(folder) / "sample" / "extracted"
        self.root.mkdir(parents=True)
        (self.root / "main.py").write_text("value = 1\n")
        self.prepare_database()
        self.client = TestClient(app)
        self.client.cookies.set(sessions.GUEST_COOKIE, "tester")
        self.repo_id = create_repository("sample", self.root, guest_id=sessions.key_of("tester"))["id"]
        self.addCleanup(store.delete, self.repo_id)

    def prepare_database(self) -> None:
        pass

    def status(self) -> str:
        return store.get(self.repo_id)["status"]

    def test_opening_a_file_does_not_load_the_whole_project(self) -> None:
        run_analysis(self.repo_id)
        file_id = store.get(self.repo_id)["analysis"]["files"][0]["id"]
        store.update(self.repo_id, summaries={file_id: "Saved."})
        base = f"/api/repositories/{self.repo_id}"
        # Without a database there is nothing to load, so only PostgreSQL counts here.
        unused = AssertionError("the full record was loaded")
        with patch.object(store, "get", side_effect=unused) if self.database_url else nullcontext():
            response = self.client.get(f"{base}/files/{file_id}")
            self.assertEqual(self.client.get(f"{base}/files/missing").status_code, 404)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            {key: response.json()[key] for key in ("path", "content", "summary")},
            {"path": "main.py", "content": "value = 1\n", "summary": "Saved."},
        )
        store.update(self.repo_id, status="analyzing", stage="scanning")
        self.assertEqual(self.client.get(f"{base}/files/{file_id}").status_code, 409)

    def test_a_failed_analysis_keeps_the_sources_so_it_can_run_again(self) -> None:
        with (
            patch.object(analysis_service, "build_analysis", side_effect=OSError("temporary")),
            self.assertLogs("app.services.analysis_service", level="ERROR"),
        ):
            run_analysis(self.repo_id)
        self.assertEqual(self.status(), "failed")

        run_analysis(self.repo_id)
        self.assertEqual(self.status(), "ready")

    def test_a_failed_reanalysis_keeps_the_stored_sources_on_vercel(self) -> None:
        stored: dict[str, bytes] = {}
        put = patch("vercel.blob.sync.put_blob", side_effect=lambda path, file, **_: stored.update({path: file.read()}))
        delete = patch("vercel.blob.sync.delete_blob", side_effect=lambda paths: [stored.pop(path) for path in paths])
        (self.root / "other.py").write_text("value = 2\n")
        with (
            patch("app.services.blob_storage.settings", SimpleNamespace(is_vercel=True)),
            patch("app.services.blob_storage.SOURCE_SHARD_MAX_BYTES", 12),
            put as upload,
            delete,
        ):
            run_analysis(self.repo_id)
            first = dict(stored)
            self.assertEqual(len(first), 2)

            original = upload.side_effect

            def fail_on_second(path, file, **options):
                if path.endswith("0001.zip"):
                    raise OSError("temporary")
                original(path, file, **options)

            upload.side_effect = fail_on_second
            with self.assertLogs("app.services.analysis_service", level="ERROR"):
                run_analysis(self.repo_id)
            self.assertEqual(stored, first)
            self.assertEqual(set(store.get(self.repo_id)["source_shards"].values()), set(first))

            upload.side_effect = original
            run_analysis(self.repo_id)
            self.assertEqual(set(store.get(self.repo_id)["source_shards"].values()), set(stored))
            self.assertIn(store.source_blob(self.repo_id, "main.py"), stored)
            self.assertEqual(len(stored), 2)

    def test_deleting_a_project_stops_its_analysis(self) -> None:
        def delete_then_build(*_args):
            store.delete(self.repo_id)
            return {"files": [], "graph": {"nodes": []}, "overview": {}, "symbol_graph": {}}

        with patch.object(analysis_service, "build_analysis", side_effect=delete_then_build):
            run_analysis(self.repo_id)
        self.assertIsNone(store.get(self.repo_id))
        self.assertFalse(self.root.parent.exists())

    def test_deleting_a_project_stops_its_import(self) -> None:
        client = TestClient(app)
        remaining = []

        def delete_then_download(_owner, _repository, _ref, destination, _token):
            repo_id = client.get("/api/repositories").json()[-1]["id"]
            self.assertEqual(client.delete(f"/api/repositories/{repo_id}").status_code, 200)
            remaining.append(repo_id)
            with zipfile.ZipFile(destination, "w") as archive:
                archive.writestr("example-main/main.py", "value = 1\n")

        with patch("app.services.github_service._download_archive", side_effect=delete_then_download):
            client.post("/api/repositories/sample")  # sets the guest cookie
            for repo in client.get("/api/repositories").json():
                store.delete(repo["id"])
            client.post("/api/repositories/import-github", json={"url": "https://github.com/octo/example"})
        self.assertEqual(client.get("/api/repositories").json(), [])
        self.assertFalse((settings.storage_dir / remaining[0]).exists())


if __name__ == "__main__":
    unittest.main()
