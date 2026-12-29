from __future__ import annotations

import re
import tomllib
from collections import defaultdict
from pathlib import Path
from typing import Any

from app.services.repository_files import read_repository_text


CATEGORY_COLORS = {
    "Component": "#A78BFA",
    "Page": "#60A5FA",
    "Store": "#FBBF24",
    "API": "#FB7185",
    "Utility": "#67E8F9",
    "Schema": "#2DD4BF",
    "Config": "#9294A3",
    "File": "#C4B5FD",
}

ENTRY_NAMES = {
    "main.py",
    "app.py",
    "server.py",
    "wsgi.py",
    "asgi.py",
    "manage.py",
    "index.js",
    "index.ts",
    "index.jsx",
    "index.tsx",
    "main.js",
    "main.ts",
    "main.jsx",
    "main.tsx",
    "server.js",
    "server.ts",
    "app.js",
    "app.ts",
}


def classify_file(path: str, name: str, extension: str, exports: list[str] | None = None) -> str:
    posix = path.replace("\\", "/").lower()
    stem = Path(name).stem.lower()
    parts = posix.split("/")

    if extension in {".json", ".yml", ".yaml", ".toml", ".ini", ".env"} or "config" in stem or stem.endswith(".config"):
        if name.lower() in {"package.json", "tsconfig.json", "pyproject.toml", "components.json"} or "config" in posix:
            return "Config"
    if name.lower() in {"vite.config.ts", "vite.config.js", "tailwind.config.js", "tailwind.config.ts"}:
        return "Config"
    if any(part in {"pages", "views", "screens", "routes"} for part in parts) and extension in {".tsx", ".jsx", ".ts", ".js"}:
        return "Page"
    if any(part in {"components", "ui"} for part in parts) or "component" in stem:
        return "Component"
    if any(part in {"store", "stores", "redux", "state"} for part in parts) or stem.endswith("store"):
        return "Store"
    if any(part in {"api", "routes", "routers", "controllers", "endpoints"} for part in parts):
        return "API"
    if any(part in {"models", "schema", "schemas", "types"} for part in parts) or "schema" in stem:
        return "Schema"
    if any(part in {"utils", "util", "helpers", "lib", "services"} for part in parts) or stem.endswith(("util", "utils", "helper", "service")):
        return "Utility"
    if extension in {".css", ".scss", ".md", ".html"}:
        return "File"
    if exports and any(item[0].isupper() for item in exports if item):
        if extension in {".tsx", ".jsx"}:
            return "Component"
    return "File"


# Package names that show a technology is used.
FRAMEWORKS = {
    "React": {"react"},
    "Vite": {"vite"},
    "FastAPI": {"fastapi"},
    "Flask": {"flask"},
    "Django": {"django"},
    "Express": {"express"},
    "Next.js": {"next"},
}
LIBRARIES = {
    "Zustand": {"zustand"},
    "React Router": {"react-router", "react-router-dom"},
    "Tailwind CSS": {"tailwindcss"},
    "Pydantic": {"pydantic"},
    "Uvicorn": {"uvicorn"},
    "SQLAlchemy": {"sqlalchemy"},
    "Prisma": {"prisma", "@prisma/client"},
    "Supabase": {"supabase", "@supabase/supabase-js"},
}
START_SCRIPT = re.compile(r"(start|dev|serve)(:|$)")
REQUIREMENT = re.compile(r"\s*([A-Za-z0-9][\w.-]*)")


def read_source(file: dict, root: Path | None) -> str:
    return file.get("content") or (read_repository_text(root, file["path"]) if root else "")


def detect_entry_points(files: list[dict], packages: list[tuple[str, Any]]) -> list[dict]:
    """packages: path and content of every package.json"""
    entries: list[dict] = []
    script_targets = set()
    for package_path, package in packages:
        scripts = package.get("scripts") if isinstance(package, dict) else None
        for name, command in (scripts.items() if isinstance(scripts, dict) else ()):
            if START_SCRIPT.match(name) and isinstance(command, str):
                folder = package_path.rpartition("/")[0]
                script_targets.update(f"{folder}/{token.removeprefix('./')}".lstrip("/") for token in command.split())

    for file in files:
        path = file["path"]
        name = file["name"].lower()
        confidence = None
        reason = None
        if path in script_targets and file["category"] != "Config":
            confidence = "confirmed"
            reason = "Referenced by a package script"
        elif name in ENTRY_NAMES and any(
            segment in {"src", "backend", "frontend", "app", "server"} or path.count("/") <= 1
            for segment in Path(path).parts
        ):
            # index files in component folders are not treated as app entry points
            parent = Path(path).parent.name.lower()
            if name.startswith("index.") and parent in {"components", "ui", "hooks", "utils", "store", "stores"}:
                continue
            if name.startswith("index.") and parent not in {"src", "frontend", "backend", "app", "server", ""} and path.count("/") > 2:
                continue
            confidence = "likely"
            reason = f"Common entry-point filename ({name})"
        elif file.get("has_main_guard") and not name.startswith("test_") and not name.endswith("_test.py"):
            confidence = "likely"
            reason = "Contains a Python __main__ guard"
        if confidence:
            entries.append(
                {
                    "file_id": file["id"],
                    "path": path,
                    "confidence": confidence,
                    "reason": reason,
                }
            )
    return entries


def detect_frameworks(files: list[dict], packages: list[tuple[str, Any]], root: Path | None = None) -> dict[str, Any]:
    languages: dict[str, int] = {}

    for file in files:
        ext = file.get("extension")
        mapping = {
            ".py": "Python",
            ".ts": "TypeScript",
            ".tsx": "TypeScript",
            ".js": "JavaScript",
            ".jsx": "JavaScript",
            ".css": "CSS",
            ".scss": "SCSS",
            ".html": "HTML",
            ".md": "Markdown",
            ".json": "JSON",
        }
        lang = mapping.get(ext)
        if lang:
            languages[lang] = languages.get(lang, 0) + 1

    dependencies = _dependencies(files, packages, root)
    return {
        "languages": languages,
        "frameworks": sorted(label for label, names in FRAMEWORKS.items() if names & dependencies.keys()),
        "libraries": sorted(label for label, names in LIBRARIES.items() if names & dependencies.keys()),
        # The manifests that prove it.
        "technology_files": {
            label: sorted({path for name in names & dependencies.keys() for path in dependencies[name]})
            for label, names in (FRAMEWORKS | LIBRARIES).items()
            if names & dependencies.keys()
        },
    }


def _dependencies(files: list[dict], packages: list[tuple[str, Any]], root: Path | None) -> dict[str, set[str]]:
    """Every listed package with the manifests that list it."""
    found: dict[str, set[str]] = defaultdict(set)
    for path, package in packages:
        for section in ("dependencies", "devDependencies", "peerDependencies"):
            listed = package.get(section) if isinstance(package, dict) else None
            if isinstance(listed, dict):
                for dependency in listed:
                    found[dependency].add(path)

    for file in files:
        name = file["name"].lower()
        requirements: list[Any] = []
        try:
            if name.startswith("requirements") and name.endswith(".txt"):
                requirements = read_source(file, root).splitlines()
            elif name == "pyproject.toml":
                requirements = _pyproject_requirements(tomllib.loads(read_source(file, root)))
        except (OSError, ValueError, RecursionError):
            continue
        for requirement in requirements:
            if isinstance(requirement, str) and (match := REQUIREMENT.match(requirement)):
                found[re.sub(r"[-_.]+", "-", match[1]).lower()].add(file["path"])
    return found


def _pyproject_requirements(data: dict) -> list[Any]:
    def table(parent: Any, key: str) -> dict:
        value = parent.get(key) if isinstance(parent, dict) else None
        return value if isinstance(value, dict) else {}

    project = table(data, "project")
    poetry = table(table(data, "tool"), "poetry")
    lists = [project.get("dependencies"), *table(project, "optional-dependencies").values(), *table(data, "dependency-groups").values()]
    found = [item for listed in lists if isinstance(listed, list) for item in listed]
    for group in (poetry, *table(poetry, "group").values()):
        found += table(group, "dependencies")
    return found
