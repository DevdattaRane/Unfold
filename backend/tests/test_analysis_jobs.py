from __future__ import annotations

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from app.config import settings
from app.services import analysis_service
from app.services.analysis_service import create_repository, run_analysis
from app.store import store


class AnalysisJobTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(settings, "storage_dir", Path(folder)))
        self.enterContext(patch.object(settings, "database_url", ""))
        self.root = Path(folder) / "sample" / "extracted"
        self.root.mkdir(parents=True)
        (self.root / "main.py").write_text("value = 1\n")
        self.repo_id = create_repository("sample", self.root)["id"]
        self.addCleanup(store.delete, self.repo_id)

    def status(self) -> str:
        return store.get(self.repo_id)["status"]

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
            self.assertEqual(len(stored), 2)


if __name__ == "__main__":
    unittest.main()
