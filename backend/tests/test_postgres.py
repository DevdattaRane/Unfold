"""Runs only when TEST_DATABASE_URL points to an empty throwaway PostgreSQL database."""
from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from app import database
from app.config import settings
from app.migrate import migrate
from app.store import store
from tests.test_analysis_jobs import AnalysisJobTests
from tests.test_comparison import ComparisonTests
from tests.test_guests import GuestIsolationTests
from tests.test_limits import LimitTests

URL = os.getenv("TEST_DATABASE_URL", "")


@unittest.skipUnless(URL, "TEST_DATABASE_URL is not set")
class PostgresLimitTests(LimitTests):
    database_url = URL

    def setUp(self) -> None:
        super().setUp()
        migrate()
        self.addCleanup(database.get_pool().close)
        with database.get_pool().connection() as connection:
            connection.execute("TRUNCATE repositories, usage_limits, login_sessions CASCADE")


@unittest.skipUnless(URL, "TEST_DATABASE_URL is not set")
class PostgresAnalysisJobTests(AnalysisJobTests):
    database_url = URL

    def prepare_database(self) -> None:
        self.enterContext(patch.object(database, "_pool", None))
        migrate()
        self.addCleanup(database.get_pool().close)
        with database.get_pool().connection() as connection:
            connection.execute("TRUNCATE repositories, usage_limits CASCADE")


@unittest.skipUnless(URL, "TEST_DATABASE_URL is not set")
class PostgresComparisonTests(ComparisonTests):
    database_url = URL
    prepare_database = PostgresAnalysisJobTests.prepare_database


@unittest.skipUnless(URL, "TEST_DATABASE_URL is not set")
class PostgresGuestIsolationTests(GuestIsolationTests):
    database_url = URL
    prepare_database = PostgresAnalysisJobTests.prepare_database


del AnalysisJobTests, ComparisonTests, GuestIsolationTests, LimitTests


@unittest.skipUnless(URL, "TEST_DATABASE_URL is not set")
class PostgresStoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.enterContext(patch.object(settings, "database_url", URL))
        self.enterContext(patch.object(database, "_pool", None))
        migrate()
        self.addCleanup(database.get_pool().close)
        self.execute("TRUNCATE repositories CASCADE")

    def execute(self, query: str) -> None:
        with database.get_pool().connection() as connection:
            connection.execute(query)

    def create(self, repo_id: str, **values) -> None:
        store.create({"id": repo_id, "name": repo_id, "created_at": "2026-01-01", "status": "uploaded", "guest_id": "tester", **values})

    def test_interrupted_jobs_are_shown_as_failed(self) -> None:
        for repo_id in ("running", "stuck", "done"):
            self.create(repo_id)
            store.update(repo_id, status="ready" if repo_id == "done" else "analyzing", stage="scanning")
        self.execute(
            "UPDATE processing_jobs SET updated_at = now() - interval '31 minutes' WHERE repository_id IN ('stuck', 'done')"
        )

        self.assertEqual(
            {repo["id"]: repo["status"] for repo in store.list(guest="tester")},
            {"running": "analyzing", "stuck": "failed", "done": "ready"},
        )
        self.assertIn("interrupted", store.public("stuck")["error"])

        store.update("stuck", status="analyzing", stage="scanning", error=None)
        self.assertEqual(store.public("stuck")["status"], "analyzing")

if __name__ == "__main__":
    unittest.main()
