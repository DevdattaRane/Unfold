"""Steps for exploring an unfamiliar project. Every step comes from what the analysis found; a step without evidence is left out."""
from __future__ import annotations

import re
from collections import Counter, deque
from typing import Any


File = dict[str, Any]

MANIFESTS = {
    "package.json": "Lists the packages and scripts",
    "pyproject.toml": "Describes the Python project and its packages",
    "requirements.txt": "Lists the Python packages",
    "setup.py": "Describes the Python package",
    "dockerfile": "Says how the container is built",
    "docker-compose.yml": "Says which services run together",
}
CATEGORIES = {
    "API": "Its name or folder says it is an API module",
    "Store": "Its name or folder says it keeps state",
    "Schema": "Its name or folder says it describes data",
}
DATABASE = {
    "sqlite3", "sqlalchemy", "psycopg", "psycopg2", "asyncpg", "pymongo", "redis", "django.db", "peewee", "sqlmodel",
    "pg", "mysql2", "mongoose", "mongodb", "ioredis", "@prisma/client", "drizzle-orm", "better-sqlite3", "typeorm", "sequelize", "knex",
}
NETWORK = {"requests", "httpx", "aiohttp", "urllib.request", "boto3", "axios", "node-fetch", "got", "ky", "socket.io-client"}
TESTS = re.compile(r"(^|/)(tests?|__tests__|specs?)/|(^|/)test_|[._](test|spec)\.\w+$", re.IGNORECASE)


def build_syllabus(analysis: dict[str, Any]) -> list[dict[str, Any]]:
    files: list[File] = analysis["files"]
    by_id = {file["id"]: file for file in files}
    inbound = analysis.get("inbound") or {}
    outbound = analysis.get("outbound") or {}
    evidence = {
        (edge["source"], edge["target"]): edge.get("data") or {}
        for edge in (analysis.get("graph") or {}).get("edges") or []
        if edge.get("label") == "imports"
    }
    code = [file for file in files if not TESTS.search(file["path"])]
    steps: list[dict[str, Any]] = []

    def item(file: File, note: str, line: int | None = None) -> dict[str, Any]:
        return {"id": file["id"], "path": file["path"], "note": note, "line": line, "connected": bool(inbound.get(file["id"]) or outbound.get(file["id"]))}

    def link(source: str, target: str, note: str = "") -> dict[str, Any]:
        proof = evidence.get((source, target), {})
        spec = proof.get("spec")
        return {
            "from": {"id": source, "path": by_id[source]["path"]},
            "to": {"id": target, "path": by_id[target]["path"]},
            "note": note or (f"Imports it as {spec}" if spec else ""),
            "evidence": proof,
        }

    def step(sid: str, title: str, goal: str, explanation: str, items: list, relations: list, action: dict) -> None:
        if items or relations:
            steps.append({
                "id": sid, "title": title, "goal": goal, "explanation": explanation,
                "files": items, "relations": relations, "action": action,
            })

    # 1. Purpose
    depth = lambda file: (file["path"].count("/"), file["path"])  # noqa: E731
    readme = sorted((file for file in files if file["name"].lower().startswith("readme")), key=depth)[:1]
    manifests = sorted((file for file in files if file["name"].lower() in MANIFESTS), key=depth)[:3]
    about = [item(file, "What the authors say about the project") for file in readme]
    about += [item(file, MANIFESTS[file["name"].lower()]) for file in manifests]
    said = (analysis.get("description") or {}).get("text")
    step(
        "purpose", "What the project is for", "Know what the project does before you read code.",
        f"The project says: “{said}”" if said else "Read what the authors wrote, then look at which packages they use.",
        about, [], {"kind": "source", "file": about[0]["id"], "label": "Read the first file"} if about else {},
    )

    # 2. Entry points
    entries = sorted(
        (entry for entry in analysis.get("entry_points") or [] if entry["file_id"] in by_id),
        key=lambda entry: (entry["confidence"] != "confirmed", -by_id[entry["file_id"]]["out_degree"], entry["path"]),
    )[:8]
    step(
        "entry", "Where the program starts", "Find the first files that run.",
        "Found by start scripts, main blocks and common file names. “Likely” means the name suggests it, nothing more.",
        [item(by_id[entry["file_id"]], f"{entry['confidence'].capitalize()}: {entry['reason']}") for entry in entries], [],
        {"kind": "focus", "file": entries[0]["file_id"], "label": "Show what it imports"} if entries else {},
    )

    # 3. Main parts
    parts: dict[str, list[File]] = {}
    for file in code:
        if part := _part(file["path"], 1):
            parts.setdefault(part, []).append(file)
    biggest = sorted(parts.items(), key=lambda entry: (-len(entry[1]), entry[0]))[:8]
    heads = [(name, members, max(members, key=lambda file: (file["rank"], file["path"]))) for name, members in biggest]
    step(
        "parts", "The main parts", "Learn how the project is divided.",
        "These are the folders at the top, each with the file that has the most connections. Tests are left out.",
        [
            item(head, f"{name}/ has {_count(len(members), 'file')}. This one has the most connections")
            for name, members, head in heads if head["rank"]
        ], [],
        {"kind": "folders", "label": "Open the folder view"},
    )

    # 4. One path through the code
    route = _long_route([entry["file_id"] for entry in entries], code, outbound)
    step(
        "route", "Follow one path", "See how one file reaches another, step by step.",
        "Each file imports the next one. These are static imports, not the order in which the program runs.",
        [], [link(a, b) for a, b in zip(route, route[1:])],
        {"kind": "trace", "from": route[0], "to": route[-1], "label": "Show this path in the graph"} if len(route) > 1 else {},
    )

    # 5. Functions and classes
    symbols = analysis.get("symbol_graph") or {}
    callers: dict[str, set[str]] = {}
    for edge in symbols.get("edges") or []:
        if edge["label"] == "calls" and edge["source"] != edge["target"]:
            callers.setdefault(edge["target"], set()).add(edge["source"])
    called = sorted(
        (
            (len(callers[node["id"]]), node["data"]) for node in symbols.get("nodes") or []
            if node["id"] in callers and node["data"]["fileId"] in by_id and not TESTS.search(by_id[node["data"]["fileId"]]["path"])
        ),
        key=lambda entry: (-entry[0], entry[1]["path"]),
    )[:8]
    step(
        "functions", "Important functions", "Know the functions that the rest of the code calls most.",
        "Counted from calls in Python files that can be followed without running the code. Other languages are not counted.",
        [
            item(by_id[data["fileId"]], f"{data['name']} is called by {_count(count, 'other function')}", data["line"])
            for count, data in called
        ], [],
        {"kind": "source", "file": called[0][1]["fileId"], "line": called[0][1]["line"], "label": "Read the most called one"} if called else {},
    )

    # 6. Data and other services
    edges_of_project = []
    for file in code:
        packages = set(file.get("external_dependencies") or [])
        if used := _known(packages, DATABASE):
            edges_of_project.append((0, file, f"Imports {used}, a database package"))
        elif used := _known(packages, NETWORK):
            edges_of_project.append((1, file, f"Imports {used}, which talks to other services"))
        elif file["category"] in CATEGORIES:
            edges_of_project.append((2, file, CATEGORIES[file["category"]]))
    edges_of_project.sort(key=lambda entry: (entry[0], -entry[1]["rank"], entry[1]["path"]))
    step(
        "data", "Data and other services", "Find where data is kept, described or fetched.",
        "Chosen by the packages a file imports, or by its name. A name can mislead, so check the file.",
        [item(file, note) for _, file, note in edges_of_project[:10]], [],
        {"kind": "impact", "file": edges_of_project[0][1]["id"], "label": "See what depends on the first one"} if edges_of_project else {},
    )

    # 7. Connections between parts
    crossing = _crossing(code, evidence)
    step(
        "connections", "How the parts work together", "See which parts of the project depend on each other.",
        "Counted from imports between folders. One example is shown for each pair.",
        [], [
            link(source, target, f"{a}/ imports from {b}/ {_count(count, 'time')}")
            for (a, b), (count, source, target) in crossing
        ],
        {"kind": "folders", "label": "Open the folder view"},
    )

    # 8. Impact
    central = sorted((file for file in code if file["in_degree"] > 1), key=lambda file: (-file["in_degree"], file["path"]))[:6]
    step(
        "impact", "What a change could reach", "Know which files to change with care.",
        "Many files import these. That does not mean every change breaks something, but it is worth a look first.",
        [
            item(file, f"Imported by {_count(file['in_degree'], 'file')}. {_count(_reach(file['id'], inbound), 'file')} could be affected in total")
            for file in central
        ], [],
        {"kind": "impact", "file": central[0]["id"], "label": "Show the impact of the first one"} if central else {},
    )
    return steps


def _count(number: int, word: str) -> str:
    return f"{number} {word}{'' if number == 1 else 's'}"


def _known(packages: set[str], names: set[str]) -> str:
    return next((package for package in sorted(packages) if package in names or package.split(".")[0] in names), "")


def _part(path: str, level: int) -> str:
    """The first folders of a path, or nothing for a file at the top."""
    return "/".join(path.split("/")[:-1][:level])


def _long_route(entries: list[str], files: list[File], outbound: dict[str, list[str]]) -> list[str]:
    """The longest of the shortest import paths that begin at an entry point."""
    allowed = {file["id"]: file for file in files}
    starts = [entry for entry in entries if entry in allowed]
    starts = starts or [file["id"] for file in sorted(files, key=lambda file: (-file["out_degree"], file["path"]))[:5]]
    best: list[str] = []
    for start in starts:
        before: dict[str, str | None] = {start: None}
        queue = deque([start])
        last = start
        while queue:
            last = queue.popleft()
            for target in outbound.get(last, []):
                if target not in before and target in allowed:
                    before[target] = last
                    queue.append(target)
        route: list[str] = []
        current: str | None = last
        while current:
            route.append(current)
            current = before[current]
        if len(route) > max(1, len(best)):
            best = route[::-1]
    # A very long path teaches less than its beginning.
    return best[:7]


def _crossing(files: list[File], imports: dict[tuple[str, str], dict[str, Any]]) -> list[tuple[tuple[str, str], tuple[int, str, str]]]:
    """Pairs of folders with imports between them, from the highest level that has at least two pairs."""
    paths = {file["id"]: file["path"] for file in files}
    pairs: Counter[tuple[str, str]] = Counter()
    for level in (1, 2, 3):
        pairs = Counter()
        example: dict[tuple[str, str], tuple[str, str]] = {}
        for source, target in imports:
            if source not in paths or target not in paths:
                continue
            pair = (_part(paths[source], level), _part(paths[target], level))
            if all(pair) and pair[0] != pair[1]:
                pairs[pair] += 1
                example.setdefault(pair, (source, target))
        if len(pairs) > 1:
            break
    return [(pair, (count, *example[pair])) for pair, count in pairs.most_common(8)]


def _reach(file_id: str, inbound: dict[str, list[str]]) -> int:
    seen = {file_id}
    queue = deque([file_id])
    while queue:
        for parent in inbound.get(queue.popleft(), []):
            if parent not in seen:
                seen.add(parent)
                queue.append(parent)
    return len(seen) - 1
