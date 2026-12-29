from __future__ import annotations

import re
import tomllib
from pathlib import Path
from typing import Any

from app.analyzers.classifier import read_source
from app.utils.secrets import redact

MAX_LENGTH = 320
# The introduction is at the top, and short input keeps the patterns below fast.
README_CHARACTERS = 10_000
REMOVED = [
    re.compile(r"<!--.*?-->", re.S),
    re.compile(r"^(```|~~~).*?^\1[^\n]*$", re.S | re.M),
    re.compile(r"!\[[^\]\n]*\](\([^)\n]*\)|\[[^\]\n]*\])"),
    re.compile(r"\[\s*\](\([^)\n]*\)|\[[^\]\n]*\])"),
    re.compile(r"<[^>\n]+>"),
]
LINK = re.compile(r"\[([^\]\n]+)\](?:\([^)\n]*\)|\[[^\]\n]*\])")
UNDERLINE = re.compile(r"\s*(=+|-{2,})\s*")
NOT_PROSE = re.compile(r"\s*(#|\||[-*+]\s|\d+[.)]\s|\[[^\]]+\]:)")


def describe_project(files: list[dict], packages: list[tuple[str, Any]], root: Path | None) -> dict[str, str] | None:
    """What the project says about itself: its README, or the description in its own manifest."""
    top = {file["name"].lower(): file for file in files if "/" not in file["path"]}
    candidates = []
    for name in ("readme.md", "readme.mdx", "readme.txt"):
        if name in top:
            candidates.append((top[name]["path"], lambda file=top[name]: _introduction(read_source(file, root))))
    for path, package in packages:
        if path == "package.json" and isinstance(package, dict):
            candidates.append((path, lambda package=package: package.get("description")))
    if "pyproject.toml" in top:
        candidates.append(("pyproject.toml", lambda: _pyproject_description(read_source(top["pyproject.toml"], root))))
    for path, read in candidates:
        try:
            text = read()
        except (OSError, ValueError, RecursionError):
            continue
        if isinstance(text, str) and text.strip():
            return {"text": _shorten(redact(" ".join(text.split()))), "path": path}
    return None


def _introduction(readme: str) -> str | None:
    """The first paragraph that is a sentence, not a title, badge, list or table."""
    text = readme[:README_CHARACTERS]
    for pattern in REMOVED:
        text = pattern.sub("", text)
    for block in re.split(r"\n\s*\n", text):
        lines: list[str] = []
        for line in block.splitlines():
            if UNDERLINE.fullmatch(line):
                lines = lines[:-1]
            elif not NOT_PROSE.match(line):
                lines.append(line.strip().removeprefix(">"))
        plain = LINK.sub(r"\1", " ".join(lines))
        plain = re.sub(r"\*+|`+|__", "", plain).strip()
        if len(plain) >= 20 and plain.count(" ") >= 3:
            return plain
    return None


def _pyproject_description(content: str) -> Any:
    data = tomllib.loads(content)
    project = data.get("project")
    return project.get("description") if isinstance(project, dict) else None


def _shorten(text: str) -> str:
    return text if len(text) <= MAX_LENGTH else text[:MAX_LENGTH].rsplit(" ", 1)[0].rstrip(" ,;:.") + "…"
