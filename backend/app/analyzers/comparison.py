"""What changed between two analyzed versions of a project."""
from __future__ import annotations

from collections import defaultdict
from typing import Any


Analysis = dict[str, Any]
TOP = "."


def compare_analyses(base: Analysis, head: Analysis) -> dict[str, Any]:
    old = {file["path"]: file for file in base["files"]}
    new = {file["path"]: file for file in head["files"]}
    base_hashes, head_hashes = _hashes(base), _hashes(head)
    states = {path: _state(path, old, new, base_hashes, head_hashes) for path in old.keys() | new.keys()}

    before, after = _imports(base), _imports(head)
    added = [(edge, _why(edge, states, old, "added")) for edge in sorted(after.keys() - before.keys())]
    removed = [(edge, _why(edge, states, new, "removed")) for edge in sorted(before.keys() - after.keys())]

    folders: dict[str, dict[str, int]] = defaultdict(lambda: dict.fromkeys(("added", "removed", "changed", "imports_added", "imports_removed"), 0))
    for path, state in states.items():
        if state in ("added", "removed", "changed"):
            folders[_folder(path)][state] += 1
    for name, edges in (("imports_added", added), ("imports_removed", removed)):
        for (source, _), _reason in edges:
            folders[_folder(source)][name] += 1

    def paths(state: str) -> list[str]:
        return sorted(path for path, found in states.items() if found == state)

    return {
        "files": {
            "added": [_link(path, new) for path in paths("added")],
            "removed": [_link(path, old) for path in paths("removed")],
            "changed": [_link(path, new) for path in paths("changed")],
            "unchanged": len(paths("unchanged")),
            # One of the versions has no text fingerprints and the sizes are the same.
            "unknown": len(paths("unknown")),
        },
        "imports": {
            "added": [{"from": _link(source, new), "to": _link(target, new), "reason": reason, "evidence": after[source, target]} for (source, target), reason in added],
            "removed": [{"from": _link(source, old), "to": _link(target, old), "reason": reason, "evidence": before[source, target]} for (source, target), reason in removed],
            "unchanged": len(before.keys() & after.keys()),
        },
        "folders": [{"name": name, **counts} for name, counts in sorted(folders.items())],
    }


def _hashes(analysis: Analysis) -> dict[str, str]:
    """Projects from before these were stored have none. They stay on the server, because short secrets could be guessed from them."""
    return {file["path"]: file["text_hash"] for file in analysis.get("raw_files") or [] if file.get("text_hash")}


def _state(path: str, old: dict, new: dict, base_hashes: dict[str, str], head_hashes: dict[str, str]) -> str:
    if path not in old:
        return "added"
    if path not in new:
        return "removed"
    before, after = base_hashes.get(path), head_hashes.get(path)
    if before and after:
        return "unchanged" if before == after else "changed"
    return "changed" if old[path]["size_bytes"] != new[path]["size_bytes"] else "unknown"


def _imports(analysis: Analysis) -> dict[tuple[str, str], dict[str, Any]]:
    """Every import with what proves it."""
    # "extends" is matched by class name alone, so it can point to the wrong file.
    path_of = {file["id"]: file["path"] for file in analysis["files"]}
    return {
        (path_of[edge["source"]], path_of[edge["target"]]): edge["data"]
        for edge in analysis["graph"]["edges"]
        if (edge.get("data") or {}).get("relationship") == "imports"
    }


def _why(edge: tuple[str, str], states: dict[str, str], other: dict, change: str) -> str:
    """Tells a real change of the code from one that only comes from how the versions were analyzed. other: the files of the version without this import."""
    source, target = edge
    if states[source] == change:
        return "file"
    if other[source].get("parse_error"):
        return "unreadable"
    if states[source] == "changed":
        return "text"
    if states[source] == "unknown":
        return "unknown"
    return "target" if states[target] == change else "analysis"


def _folder(path: str) -> str:
    return path.split("/", 1)[0] if "/" in path else TOP


def _link(path: str, files: dict) -> dict[str, str]:
    return {"id": files[path]["id"], "path": path}
