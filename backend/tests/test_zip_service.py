from __future__ import annotations

import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException, UploadFile

from app.config import settings
from app.services.zip_service import extract_zip


def make_archive(files: dict[str, bytes]) -> io.BytesIO:
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, "w") as zipped:
        for name, content in files.items():
            zipped.writestr(name, content)
    archive.seek(0)
    return archive


class ZipExtractionTests(unittest.TestCase):
    def test_rejects_an_empty_archive_with_a_clear_error(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(HTTPException) as raised:
                extract_zip(
                    UploadFile(filename="empty.zip", file=make_archive({})),
                    Path(directory) / "extracted",
                )

        self.assertIn("empty", raised.exception.detail.lower())

    def test_distinguishes_unsupported_files_from_an_empty_archive(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(HTTPException) as raised:
                extract_zip(
                    UploadFile(filename="binary-only.zip", file=make_archive({"logo.png": b"image"})),
                    Path(directory) / "extracted",
                )

        self.assertIn("no supported source", raised.exception.detail.lower())

    def test_extracts_supported_source_files(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            count = extract_zip(
                UploadFile(
                    filename="source.zip",
                    file=make_archive({"src/main.py": b"print('hello')"}),
                ),
                Path(directory) / "extracted",
            )

        self.assertEqual(count, 1)

    def test_skips_a_file_over_the_size_limit(self) -> None:
        archive = make_archive({"data.json": b"1" * (1024 * 1024 + 1), "main.py": b"value = 1"})
        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(settings, "max_file_size_mb", 1),
            self.assertLogs("app.services.zip_service", level="WARNING"),
        ):
            dest = Path(directory) / "extracted"
            self.assertEqual(extract_zip(UploadFile(filename="source.zip", file=archive), dest), 1)
            self.assertEqual([path.name for path in dest.iterdir()], ["main.py"])

    def test_unwraps_a_root_folder_containing_an_entry_with_the_same_name(self) -> None:
        for files, expected in (
            ({"foo/foo/main.py": b"x = 1", "foo/README.md": b"# foo"}, ["README.md", "foo/main.py"]),
            ({"foo/foo/main.py": b"x = 1"}, ["foo/main.py"]),
            ({"foo.py/foo.py": b"x = 1"}, ["foo.py"]),
        ):
            with self.subTest(files=list(files)), tempfile.TemporaryDirectory() as directory:
                dest = Path(directory) / "extracted"
                extract_zip(UploadFile(filename="source.zip", file=make_archive(files)), dest)
                extracted = sorted(p.relative_to(dest).as_posix() for p in dest.rglob("*") if p.is_file())
                self.assertEqual(extracted, expected)
                self.assertEqual(list(Path(directory).iterdir()), [dest])


if __name__ == "__main__":
    unittest.main()
