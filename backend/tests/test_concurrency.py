from __future__ import annotations

import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.services.analysis_service import create_repository
from app.store import store


class ConcurrencyTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(settings, "storage_dir", Path(folder)))
        self.enterContext(patch.object(settings, "database_url", ""))
        # Entering the client makes all requests share one event loop, like a real server.
        self.client = self.enterContext(TestClient(app))
        self.threads = self.enterContext(ThreadPoolExecutor(60))
        self.release = threading.Event()
        self.addCleanup(self.release.set)

    def ready_repository(self) -> str:
        root = settings.storage_dir / "sample" / "extracted"
        root.mkdir(parents=True)
        files = []
        for name in ("a", "b"):
            (root / f"{name}.py").write_text("value = 1\n")
            files.append({"id": name, "path": f"{name}.py", "name": f"{name}.py", "category": "File"})
        repo = create_repository("sample", root)
        self.addCleanup(store.delete, repo["id"])
        store.update(repo["id"], status="ready", stage="ready", analysis={"files": files, "raw_files": files})
        return repo["id"]

    def test_waiting_ai_calls_do_not_block_other_requests(self) -> None:
        repo_id = self.ready_repository()
        both_waiting = threading.Barrier(3)

        def slow_generate(_prompt):
            both_waiting.wait(5)
            self.release.wait(5)
            return "Summary."

        with (
            patch("app.routes.ai.generate", side_effect=slow_generate),
            patch("app.routes.ai.retrieve_context", return_value=[]),
        ):
            summaries = [
                self.threads.submit(self.client.post, f"/api/repositories/{repo_id}/files/{name}/summarize")
                for name in ("a", "b")
            ]
            both_waiting.wait(5)
            started = time.monotonic()
            health = self.client.get("/api/health")
            waited = time.monotonic() - started
            self.release.set()
            responses = [summary.result(10) for summary in summaries]

        self.assertEqual(health.status_code, 200)
        self.assertLess(waited, 2)
        self.assertEqual([response.status_code for response in responses], [200, 200])
        self.assertEqual(store.get(repo_id)["summaries"], {"a": "Summary.", "b": "Summary."})

    def test_many_waiting_imports_do_not_block_other_requests(self) -> None:
        started_import = threading.Event()

        def slow_import(*_args):
            started_import.set()
            self.release.wait(5)

        with patch("app.routes.repositories.import_github_repository", side_effect=slow_import):
            imports = [
                self.threads.submit(
                    self.client.post, "/api/repositories/import-github", json={"url": "https://github.com/octo/example"}
                )
                for _ in range(45)
            ]
            started_import.wait(5)
            time.sleep(0.5)
            started = time.monotonic()
            listed = self.client.get("/api/repositories")
            waited = time.monotonic() - started
            self.release.set()
            responses = [item.result(20) for item in imports]

        for response in responses:
            self.addCleanup(store.delete, response.json()["id"])
        self.assertEqual(listed.status_code, 200)
        self.assertLess(waited, 2)


if __name__ == "__main__":
    unittest.main()
