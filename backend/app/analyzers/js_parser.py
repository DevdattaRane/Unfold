from __future__ import annotations

import json
import re
from bisect import bisect_left
from pathlib import PurePosixPath
from typing import Any


# Strings are matched first, so comment marks inside them are left alone.
# The closing quote is optional, or a long line of unclosed strings takes quadratic time.
COMMENT_RE = re.compile(
    r"""("(?:\\.|[^"\\\n])*+"?|'(?:\\.|[^'\\\n])*+'?|`(?:\\.|[^`\\])*+`?)|//[^\n]*|/\*.*?(?:\*/|\Z)""", re.DOTALL
)
IMPORT_FROM_RE = re.compile(
    # Never read past the next import/export, or a long run of them takes quadratic time.
    r"""(?:import|export)\s++(?:type\s++)?(?:(?:(?!(?:import|export)\s)[\w*\s{},$])+from\s++)?['"]([^'"]+)['"]""",
    re.MULTILINE,
)
EXPORT_NAMES_RE = re.compile(
    r"""export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|enum|type|interface)\s+([A-Za-z_$][\w$]*)"""
)
REQUIRE_RE = re.compile(r"""require\(\s*['"]([^'"]+)['"]\s*\)""")
DYNAMIC_IMPORT_RE = re.compile(r"""import\(\s*['"]([^'"]+)['"]\s*\)""")
EXTENDS_RE = re.compile(r"""class\s+([A-Za-z_$][\w$]*)\s+extends\s+([A-Za-z_$][\w$]*)""")

RESOLVE_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ""]


def parse_javascript(path: str, source: str) -> dict[str, Any]:
    source = _without_comments(source)
    line_ends = [match.start() for match in re.finditer("\n", source)]
    lines: dict[str, int] = {}
    for regex in (IMPORT_FROM_RE, REQUIRE_RE, DYNAMIC_IMPORT_RE):
        for match in regex.finditer(source):
            line = bisect_left(line_ends, match.start(1)) + 1
            lines[match[1]] = min(line, lines.get(match[1], line))

    imports = [{"module": spec, "line": line} for spec, line in lines.items()]
    exports = EXPORT_NAMES_RE.findall(source)
    inheritance = [
        {"child": match[1], "parent": match[2], "line": bisect_left(line_ends, match.start()) + 1}
        for match in EXTENDS_RE.finditer(source)
    ]
    return {
        "imports": imports,
        "exports": exports,
        "classes": [{"name": item["child"], "bases": [item["parent"]]} for item in inheritance],
        "functions": [],
        "inheritance": inheritance,
        "has_main_guard": False,
        "parse_error": None,
        "source_path": path,
    }


def resolve_js_import(spec: str, current_path: str, path_index: dict[str, str]) -> str | None:
    if not spec.startswith("."):
        return None
    return _existing_js(f"{PurePosixPath(current_path).parent}/{spec}", path_index)


class JsAliases:
    """Finds files imported by an alias or package name instead of a relative path."""

    def __init__(self, configs: list[tuple[str, Any]], path_index: dict[str, str]) -> None:
        self.path_index = path_index
        self.packages: dict[str, tuple[str, str]] = {}
        # (folder the alias applies to, text before "*", text after "*" or None for an exact name, targets, only a guess)
        self.aliases: list[tuple[str, str, str | None, list[str], bool]] = []
        self._by_folder: dict[str, list[tuple[str, str | None, list[str], bool]]] = {}
        for path, data in configs:
            if not isinstance(data, dict):
                continue
            folder = _parent(path)
            if path.rpartition("/")[2] == "package.json":
                if isinstance(data.get("name"), str):
                    entry = data.get("source") or data.get("module") or data.get("main")
                    self.packages.setdefault(data["name"], (folder, entry if isinstance(entry, str) else ""))
                self.aliases.append((folder, "@/", "", [f"{folder}/src/*", f"{folder}/*"], True))
                continue
            options = data.get("compilerOptions")
            if not isinstance(options, dict):
                continue
            base = options.get("baseUrl")
            if isinstance(base, str):
                base = f"{folder}/{base}"
                self.aliases.append((folder, "", "", [f"{base}/*"], False))
            else:
                base = folder
            paths = options.get("paths")
            for pattern, targets in (paths.items() if isinstance(paths, dict) else ()):
                if isinstance(targets, list):
                    before, star, after = pattern.partition("*")
                    found = [f"{base}/{target}" for target in targets if isinstance(target, str)]
                    self.aliases.append((folder, before, after if star else None, found, False))

    def resolve(self, spec: str, current_path: str) -> tuple[str | None, str | None]:
        """The file, and why it is only a guess."""
        folder = _parent(current_path)
        if folder not in self._by_folder:
            # The closest config file wins, then the longest alias. The usual "@/" guess comes last.
            nearby = [item for item in self.aliases if not item[0] or f"{folder}/".startswith(f"{item[0]}/")]
            nearby.sort(key=lambda item: (len(item[0]), len(item[1])), reverse=True)
            self._by_folder[folder] = [item[1:] for item in nearby]
        for before, after, targets, guess in self._by_folder[folder]:
            if after is None:
                if spec != before:
                    continue
                middle = ""
            elif spec.startswith(before) and spec.endswith(after) and len(spec) >= len(before) + len(after):
                middle = spec[len(before) : len(spec) - len(after)]
            else:
                continue
            for target in targets:
                if resolved := _existing_js(target.replace("*", middle), self.path_index):
                    return resolved, "alias" if guess else None
        return self._resolve_package(spec)

    def _resolve_package(self, spec: str) -> tuple[str | None, str | None]:
        parts = spec.split("/")
        size = 2 if spec.startswith("@") else 1
        package = self.packages.get("/".join(parts[:size]))
        if not package:
            return None, None
        folder, entry = package
        inner = "/".join(parts[size:])
        candidates = [inner, f"src/{inner}"] if inner else [*([entry] if entry else []), "src/index", "index"]
        for candidate in candidates:
            if resolved := _existing_js(f"{folder}/{candidate}", self.path_index):
                # The named file is certain. The others stand in for a build result that is not in the project.
                return resolved, None if candidate == (inner or entry or "index") else "package-entry"
        return None, None


def parse_json_with_comments(text: str) -> Any:
    return json.loads(re.sub(r",(?=\s*[}\]])", "", _without_comments(text)))


def _without_comments(source: str) -> str:
    return COMMENT_RE.sub(lambda match: match[1] or " " + "\n" * match[0].count("\n"), source)


def _parent(path: str) -> str:
    return path.rpartition("/")[0]


def _existing_js(raw: str, path_index: dict[str, str]) -> str | None:
    raw = _normalize(raw.partition("?")[0])
    candidates = [raw + ext for ext in RESOLVE_EXTS]
    # TypeScript files are often imported by the name of the JavaScript file they become.
    stem, dot, ext = raw.rpartition(".")
    candidates += [f"{stem}.{typed}" for typed in {"js": ("ts", "tsx"), "jsx": ("tsx",)}.get(ext if dot else "", ())]
    candidates += [f"{raw}/index{ext}" for ext in RESOLVE_EXTS if ext]
    return next((candidate for candidate in candidates if candidate in path_index), None)


def _normalize(path: str) -> str:
    parts: list[str] = []
    for part in path.replace("\\", "/").split("/"):
        if part in ("", "."):
            continue
        if part == "..":
            if parts:
                parts.pop()
            continue
        parts.append(part)
    return "/".join(parts)
