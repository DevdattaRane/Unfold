from __future__ import annotations

import io
import json
import tempfile
import unittest
import zipfile
from collections import Counter
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException, UploadFile

from app.config import settings
from app.services import github_service
from app.services.analysis_service import create_repository
from app.services.zip_service import archive_commit, extract_zip
from app.store import RepositoryStore
from tests.test_import_resolution import analyze

COMMIT = "7fd1a60b01f91b314f59955a4e4d4e80d8edf11d"


def archive(files: dict[str, bytes], comment: str = "") -> io.BytesIO:
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as zipped:
        zipped.comment = comment.encode()
        for name, content in files.items():
            zipped.writestr(name, content)
    data.seek(0)
    return data


class LinkTests(unittest.TestCase):
    def test_accepts_the_ways_people_write_a_repository(self) -> None:
        for link in (
            "https://github.com/owner/repo",
            "http://www.github.com/owner/repo/",
            "github.com/owner/repo",
            "owner/repo",
            "git@github.com:owner/repo.git",
        ):
            with self.subTest(link):
                target = github_service.parse_github_url(link)
                self.assertEqual((target.owner, target.repository, target.ref_path), ("owner", "repo", ()))

    def test_says_what_is_wrong_with_a_link(self) -> None:
        for link, ref, message in (
            ("https://gitlab.com/owner/repo", "", "Only GitHub"),
            ("https://github.com.evil.example/owner/repo", "", "Only GitHub"),
            ("https://user@github.com/owner/repo", "", "repository URL"),
            ("owner", "", "repository URL"),
            ("https://github.com/owner/repo/tree/main", "dev", "already names a branch"),
            ("owner/repo", "../../other", "not a valid name"),
            ("owner/repo", "a b", "not a valid name"),
        ):
            with self.subTest(link=link, ref=ref), self.assertRaises(HTTPException) as raised:
                github_service.parse_github_url(link, ref)
            self.assertIn(message, raised.exception.detail)

    def test_a_chosen_branch_is_never_shortened_to_another_one(self) -> None:
        target = github_service.parse_github_url("owner/repo", "feature/new-ui")
        self.assertEqual(target.ref_path, ("feature/new-ui",))
        with patch.object(github_service, "_github_api_json", side_effect=[None, {"id": 1}]) as request:
            with self.assertRaisesRegex(github_service.GitHubImportError, "feature/new-ui"):
                github_service._resolve_ref("owner", "repo", target.ref_path)
        self.assertEqual(request.call_count, 2)


class CommitTests(unittest.TestCase):
    def test_reads_only_real_commits_from_the_zip(self) -> None:
        self.assertEqual(archive_commit(archive({"a.py": b""}, COMMIT)), COMMIT)
        self.assertIsNone(archive_commit(archive({"a.py": b""}, "made by hand")))
        self.assertIsNone(archive_commit(archive({"a.py": b""})))
        self.assertIsNone(archive_commit(io.BytesIO(b"no zip")))

    def test_an_import_stores_the_branch_the_commit_and_what_was_left_out(self) -> None:
        files = {"repo-7fd1a60/main.py": b"import os\n", "repo-7fd1a60/logo.png": b"x", "repo-7fd1a60/.env": b"A=1"}
        with tempfile.TemporaryDirectory() as directory, patch.object(settings, "storage_dir", Path(directory)):
            store = RepositoryStore()

            def download(owner, repository, ref, destination, token):
                self.assertEqual(ref, "dev")
                destination.write(archive(files, COMMIT).read())

            with (
                patch("app.services.analysis_service.store", store),
                patch.object(github_service, "store", store),
                patch.object(github_service, "_resolve_ref", return_value="dev"),
                patch.object(github_service, "_download_archive", side_effect=download),
            ):
                create_repository("repo", Path(directory) / "one" / "extracted", owner="owner", repo_id="one", source="github")
                github_service.import_github_repository("one", "owner", "repo", ("dev",))
            public = store.public("one")
            self.assertEqual(public["status"], "ready", public["error"])
            self.assertEqual((public["source"], public["source_url"]), ("github", "https://github.com/owner/repo"))
            self.assertEqual((public["ref"], public["commit"]), ("dev", COMMIT))
            self.assertTrue(public["analyzed_at"])
            self.assertEqual(store.get("one")["skipped"], {"unsupported": 1, "secret": 1})

    def test_counts_skipped_files_by_reason(self) -> None:
        skipped: Counter[str] = Counter()
        files = {
            "main.py": b"a = 1",
            "node_modules/x/index.js": b"",
            "logo.png": b"",
            "package-lock.json": b"{}",
            "binary.txt": b"a\0b",
            "server.key": b"",
            "big.json": b"1" * (settings.max_file_bytes + 1),
            "__MACOSX/main.py": b"",
        }
        with tempfile.TemporaryDirectory() as directory, self.assertLogs("app.services.zip_service"):
            extracted = extract_zip(UploadFile(filename="a.zip", file=archive(files)), Path(directory) / "out", skipped)
        self.assertEqual(extracted, 1)
        self.assertEqual(skipped, {"ignored": 1, "unsupported": 3, "secret": 1, "large": 1})


class DescriptionTests(unittest.TestCase):
    def describe(self, sources: dict[str, str]):
        return analyze({"main.py": "", **sources})["description"]

    def test_takes_the_first_sentence_of_the_readme(self) -> None:
        readme = (
            "<!-- a comment -->\n<p align=center><img src=logo.png></p>\n\nThe Tool\n========\n\n"
            "[![build](https://a/b.svg)](https://a) ![x][y]\n\n- one item in a list of things\n\n"
            "```sh\nnpm install the whole thing now\n```\n\n"
            "**Tool** reads your [code](https://a.b/c) and draws\nits `imports` as a map.\n\nMore text that is not used here."
        )
        self.assertEqual(self.describe({"README.md": readme}), {"text": "Tool reads your code and draws its imports as a map.", "path": "README.md"})

    def test_falls_back_to_the_manifest_and_never_to_a_subfolder(self) -> None:
        package = json.dumps({"description": "A small tool"})
        self.assertEqual(self.describe({"README.md": "# Tool", "package.json": package}), {"text": "A small tool", "path": "package.json"})
        self.assertEqual(self.describe({"pyproject.toml": '[project]\ndescription = "From Python"'})["text"], "From Python")
        self.assertIsNone(self.describe({"web/README.md": "This folder only holds the web part of it.", "web/package.json": package}))
        self.assertIsNone(self.describe({"package.json": '{"description": 3}', "pyproject.toml": "[broken"}))

    def test_hides_secrets_and_shortens_long_text(self) -> None:
        secret = "ghp_" + "a" * 30
        text = self.describe({"README.md": f"Call the service with {secret} in the header. " + "word " * 200})["text"]
        self.assertNotIn(secret, text)
        self.assertLess(len(text), 330)
        self.assertTrue(text.endswith("…"))


class EvidenceTests(unittest.TestCase):
    def test_names_the_files_that_prove_a_technology(self) -> None:
        result = analyze(
            {
                "web/package.json": json.dumps({"dependencies": {"react": "19"}}),
                "admin/package.json": json.dumps({"dependencies": {"react": "19", "vite": "8"}}),
                "requirements.txt": "FastAPI>=0.1",
            }
        )
        self.assertEqual(
            result["technology_files"],
            {"React": ["admin/package.json", "web/package.json"], "Vite": ["admin/package.json"], "FastAPI": ["requirements.txt"]},
        )


if __name__ == "__main__":
    unittest.main()
