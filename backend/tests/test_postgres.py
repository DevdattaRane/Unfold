"""Runs only when TEST_DATABASE_URL points to an empty throwaway PostgreSQL database."""
from __future__ import annotations

import os
import unittest

from app import database
from app.config import settings
from app.migrate import migrate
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


del LimitTests

if __name__ == "__main__":
    unittest.main()
