from __future__ import annotations

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app


class LargeAnswerTests(unittest.TestCase):
    def test_large_answers_are_streamed_in_small_parts(self) -> None:
        # Non-English text checks that splitting inside a character is safe.
        nodes = [{"id": str(number), "data": {"name": "файл" * 20}} for number in range(12_000)]
        analysis = {"graph": {"nodes": nodes, "edges": []}}
        repo = {"status": "ready", "stage": "ready", "analysis": analysis}
        with (
            patch("app.main.store.visible", return_value=True),
            patch("app.routes.repositories.store.get", return_value=repo),
            TestClient(app).stream("GET", "/api/repositories/large/graph") as response,
        ):
            self.assertNotIn("content-length", response.headers)
            self.assertEqual(response.headers["content-type"], "application/json")
            response.read()
        self.assertGreater(len(response.content), 5_000_000)
        self.assertEqual(response.json(), analysis["graph"])


if __name__ == "__main__":
    unittest.main()
