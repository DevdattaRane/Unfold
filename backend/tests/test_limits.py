from __future__ import annotations

import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import database, limits, sessions
from app.config import settings
from app.main import app


class LimitTests(unittest.TestCase):
    database_url = ""

    def setUp(self) -> None:
        folder = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(settings, "storage_dir", Path(folder)))
        self.enterContext(patch.object(settings, "database_url", self.database_url))
        self.enterContext(patch.object(database, "_pool", None))
        self.enterContext(patch.dict(limits._counts, clear=True))
        # Background work is not needed here.
        self.enterContext(patch("app.routes.repositories.run_analysis"))
        self.client = TestClient(app)
        self.other = TestClient(app)

    def add_sample(self, client: TestClient) -> str:
        response = client.post("/api/repositories/sample")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["id"]

    def test_guests_can_only_delete_their_own_projects(self) -> None:
        repo_id = self.add_sample(self.client)
        self.add_sample(self.other)
        path = f"/api/repositories/{repo_id}"

        self.assertEqual(self.other.get(path).status_code, 200)
        self.assertEqual(self.other.delete(path).status_code, 403)
        self.assertEqual(TestClient(app).delete(path).status_code, 403)
        self.assertEqual(self.client.delete(path).status_code, 200)

    def test_imports_and_ai_requests_have_separate_hourly_limits(self) -> None:
        with patch.object(settings, "imports_per_hour", 2), patch.object(settings, "ai_requests_per_hour", 1):
            repo_id = self.add_sample(self.client)
            self.add_sample(self.client)
            blocked = self.other.post("/api/repositories/sample")
            self.assertEqual(blocked.status_code, 429)
            self.assertIn("hourly limit", blocked.json()["detail"])

            chat = f"/api/repositories/{repo_id}/chat"
            self.assertEqual(self.client.post(chat, json={"message": "Hi"}).status_code, 409)
            self.assertEqual(self.client.post(chat, json={"message": "Hi"}).status_code, 429)
            self.assertEqual(self.client.get("/api/repositories").status_code, 200)

            # A signed-in account has its own count.
            self.client.cookies.set(sessions.COOKIE, sessions.issue("github:77", "Tester", ""))
            self.add_sample(self.client)

            with patch("app.limits.time.time", return_value=limits.time.time() + 3600):
                self.add_sample(self.other)

    def test_upload_tickets_are_signed_and_limited(self) -> None:
        path = "/api/repositories/upload/ticket"
        with patch.dict(os.environ, {"BLOB_READ_WRITE_TOKEN": ""}):
            self.assertEqual(self.client.post(path).status_code, 503)
        with patch.dict(os.environ, {"BLOB_READ_WRITE_TOKEN": "example"}), patch.object(settings, "imports_per_hour", 2):
            self.assertRegex(self.client.post(path).json()["ticket"], r"^\d{10}\.[\w-]{43}$")
            self.assertEqual(self.client.post(path).status_code, 429)


if __name__ == "__main__":
    unittest.main()
