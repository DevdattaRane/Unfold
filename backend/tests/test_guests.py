from __future__ import annotations

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import database, limits, sessions
from app.config import settings
from app.main import app
from app.services.analysis_service import create_repository
from app.store import store


class GuestIsolationTests(unittest.TestCase):
    database_url = ""

    def prepare_database(self) -> None:
        """The PostgreSQL tests create the tables here."""

    def setUp(self) -> None:
        self.folder = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.object(settings, "storage_dir", self.folder))
        self.enterContext(patch.object(settings, "database_url", self.database_url))
        self.enterContext(patch.dict(limits._counts, clear=True))
        self.prepare_database()
        self.owner = TestClient(app)
        self.repo_id = self.add_sample(self.owner)
        self.path = f"/api/repositories/{self.repo_id}"

    def add_sample(self, client: TestClient) -> str:
        response = client.post("/api/repositories/sample")
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["id"]

    def listed(self, client: TestClient) -> list[str]:
        return [repo["id"] for repo in client.get("/api/repositories").json()]

    def strangers(self) -> dict[str, TestClient]:
        guest, forged, empty, account = (TestClient(app) for _ in range(4))
        self.other_id = self.add_sample(guest)
        # What the database holds is not the secret itself, so knowing it must not open anything.
        forged.cookies.set(sessions.GUEST_COOKIE, store.get(self.repo_id)["guest_id"])
        empty.cookies.set(sessions.GUEST_COOKIE, "")
        account.cookies.set(sessions.COOKIE, sessions.issue("github:1", "Tester", ""))
        return {"no cookie": TestClient(app), "guest": guest, "forged": forged, "empty": empty, "account": account}

    def test_every_route_of_a_guest_project_is_closed_to_everyone_else(self) -> None:
        strangers = self.strangers()
        routes = [
            (method, route)
            for route, operations in app.openapi()["paths"].items() if "{repository_id}" in route
            for method in operations
        ]
        self.assertGreater(len(routes), 15)
        for who, client in strangers.items():
            self.assertNotIn(self.repo_id, self.listed(client), who)
            for method, route in routes:
                with self.subTest(who=who, method=method, route=route):
                    path = route.replace("{repository_id}", self.repo_id).replace("{file_id}", "x").replace("{section_id}", "x")
                    body = {"json": {"message": "Hi", "file_id": "x"}} if method == "post" else {}
                    response = client.request(method, path, params={"base": self.repo_id}, **body)
                    self.assertEqual((response.status_code, response.json()["detail"]), (404, "Repository not found."))
        self.assertEqual(self.listed(self.owner), [self.repo_id])
        self.assertEqual(self.owner.get(self.path).json()["status"], "ready")

    def test_a_guest_cannot_compare_with_the_project_of_another_guest(self) -> None:
        guest = self.strangers()["guest"]
        response = guest.get(f"/api/repositories/{self.other_id}/compare", params={"base": self.repo_id})
        self.assertEqual(response.status_code, 404)

    def test_a_guest_keeps_the_project_after_signing_in_and_out(self) -> None:
        self.owner.cookies.set(sessions.COOKIE, sessions.issue("github:1", "Tester", ""))
        self.assertEqual(self.listed(self.owner), [])
        self.assertEqual(self.owner.get(self.path).status_code, 404)
        account_project = self.add_sample(self.owner)
        self.owner.post("/api/auth/logout")
        self.assertEqual(self.listed(self.owner), [self.repo_id])
        self.assertEqual(self.owner.get(f"/api/repositories/{account_project}").status_code, 404)
        self.assertEqual(self.owner.delete(self.path).status_code, 200)

    def test_the_guest_secret_is_neither_stored_nor_shown(self) -> None:
        secret = self.owner.cookies[sessions.GUEST_COOKIE]
        self.assertNotIn(secret, str(store.get(self.repo_id)))
        shown = self.owner.get(self.path)
        self.assertNotIn("guest_id", shown.json())
        self.assertIn("no-store", shown.headers["cache-control"])
        cookie = self.owner.get("/api/repositories").headers["set-cookie"].lower()
        for part in ("httponly", "samesite=lax", "path=/api"):
            self.assertIn(part, cookie)

    def test_projects_without_an_owner_are_only_shown_on_a_local_unfold(self) -> None:
        old = create_repository("old", self.folder / "old" / "extracted")["id"]
        for client in (self.owner, TestClient(app)):
            self.assertEqual(old in self.listed(client), not self.database_url)
            self.assertEqual(client.get(f"/api/repositories/{old}").status_code, 404 if self.database_url else 200)


if __name__ == "__main__":
    unittest.main()
