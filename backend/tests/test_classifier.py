from __future__ import annotations

import json
import unittest

from tests.test_import_resolution import analyze


def technologies(sources: dict[str, str]) -> list[str]:
    result = analyze(sources)
    return result["frameworks"] + result["libraries"]


def entry_points(sources: dict[str, str]) -> dict[str, str]:
    return {item["path"]: item["confidence"] for item in analyze(sources)["entry_points"]}


class TechnologyTests(unittest.TestCase):
    def test_only_real_dependencies_count(self) -> None:
        package = {
            "description": "The next express way to invite flask users",
            "scripts": {"next": "echo react"},
            "dependencies": {"next-themes": "1", "preact": "1", "vitest": "1"},
        }
        requirements = "# fastapi was removed\nflask-less==1\n-r django.txt\n"
        self.assertEqual(technologies({"package.json": json.dumps(package), "requirements.txt": requirements}), [])

    def test_dependencies_of_every_manifest_are_found(self) -> None:
        self.assertEqual(
            technologies(
                {
                    "package.json": json.dumps({"devDependencies": {"vite": "8"}}),
                    "web/package.json": json.dumps({"dependencies": {"next": "16", "@prisma/client": "7"}}),
                    "requirements-dev.txt": "Django[bcrypt] >= 5 ; python_version > '3'\nSQLAlchemy",
                    "api/pyproject.toml": '[project]\ndependencies = ["fastapi>=0.1", "uvicorn[standard]"]',
                    "old/pyproject.toml": '[tool.poetry.dependencies]\nflask = "^3"',
                }
            ),
            ["Django", "FastAPI", "Flask", "Next.js", "Vite", "Prisma", "SQLAlchemy", "Uvicorn"],
        )

    def test_odd_manifests_are_ignored(self) -> None:
        for content in ("[broken", "project = 3", "[project]\ndependencies = 3", "[project]\ndependencies = [3]"):
            with self.subTest(content):
                self.assertEqual(technologies({"pyproject.toml": content, "package.json": '{"dependencies": ["react"]}'}), [])


class EntryPointTests(unittest.TestCase):
    def test_start_scripts_confirm_only_the_file_they_run(self) -> None:
        package = {"scripts": {"start": "node ./lib/run.js", "dev": "vite --config vite.config.js", "lint": "eslint ./ lib/other.js"}}
        self.assertEqual(
            entry_points(
                {
                    "web/package.json": json.dumps(package),
                    "web/lib/run.js": "",
                    "web/lib/other.js": "",
                    "web/vite.config.js": "",
                    "lib/run.js": "",
                    "web/lib/prerun.js": "",
                }
            ),
            {"web/lib/run.js": "confirmed"},
        )

    def test_test_files_are_not_entry_points(self) -> None:
        guard = "if __name__ == '__main__':\n    pass\n"
        self.assertEqual(entry_points({"tests/test_a.py": guard, "tools/convert.py": guard}), {"tools/convert.py": "likely"})


if __name__ == "__main__":
    unittest.main()
