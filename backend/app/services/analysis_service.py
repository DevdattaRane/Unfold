from __future__ import annotations

import logging
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from threading import BoundedSemaphore
from typing import Any

from anyio import CapacityLimiter
from anyio.to_thread import run_sync

from app.analyzers.graph_builder import build_analysis
from app.analyzers.scanner import scan_repository
from app.analyzers.syllabus import build_syllabus
from app.config import settings
from app.services.blob_storage import delete_blob_paths, upload_repository_sources
from app.store import store
from app.utils.ids import new_id
from app.utils.filesystem import remove_tree


_analysis_slots = BoundedSemaphore(max(1, settings.max_concurrent_analyses))
logger = logging.getLogger(__name__)
# Imports and analyses take minutes, so they must not use up the threads that serve normal pages.
_job_limiter = CapacityLimiter(4)


class RepositoryDeleted(Exception):
    pass


def report_progress(repo_id: str, **changes: Any) -> None:
    if store.update(repo_id, **changes) is None:
        raise RepositoryDeleted


async def run_job(job, *args) -> None:
    await run_sync(job, *args, limiter=_job_limiter)


def create_repository(name: str, extract_dir: Path, owner: str = "local", repo_id: str | None = None, account_id: str | None = None, guest_id: str | None = None, **details: Any) -> dict[str, Any]:
    """details: source, source_url, ref, commit and skipped, as far as they are known."""
    repo = {
        "id": repo_id or new_id(),
        "name": name,
        "account_id": account_id,
        "guest_id": guest_id,
        "owner": owner,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "uploaded",
        "stage": "uploaded",
        "error": None,
        "extract_dir": str(extract_dir),
        "analysis": None,
        "summaries": {},
        "repo_summary": None,
        "chat": [],
        "syllabus_progress": {},
        "file_count": 0,
        "analyzed_files": 0,
        "language": None,
        "warning": None,
        **details,
    }
    store.create(repo)
    return repo


def package_names(nodes: list[dict]) -> dict[str, str]:
    """Package of every file: the closest folder with a manifest, else the top folder."""
    manifests = {"package.json", "pyproject.toml", "Cargo.toml", "go.mod", "pom.xml"}
    roots = {n["data"]["path"].rpartition("/")[0] for n in nodes if n["data"]["name"] in manifests}
    names: dict[str, str] = {}
    directory_groups: dict[str, str] = {}
    for node in nodes:
        directory = node["data"]["path"].rpartition("/")[0]
        if directory not in directory_groups:
            root = directory
            while root and root not in roots:
                root = root.rpartition("/")[0]
            directory_groups[directory] = root or directory.partition("/")[0] or "."
        names[node["id"]] = directory_groups[directory]
    return names


def package_counts(nodes: list[dict]) -> dict[str, int]:
    return dict(Counter(package_names(nodes).values()))


def run_analysis(repo_id: str) -> None:
    with _analysis_slots:
        repo = store.get(repo_id)
        if not repo:
            return
        root = Path(repo["extract_dir"])
        source_shards: dict[str, str] = {}
        try:
            report_progress(repo_id, stage="scanning")
            scanned = scan_repository(root)
            report_progress(repo_id, stage="detecting_imports")
            analysis = build_analysis(scanned["files"], scanned["tree"], root)
            report_progress(
                repo_id,
                stage="preparing_sources",
                analyzed_files=sum(1 for file in analysis["files"] if file.get("analyzed")),
                package_counts=package_counts(analysis["graph"]["nodes"]),
                graph_version=new_id(),
                analysis={"graph": analysis["graph"], "overview": analysis["overview"], "symbol_graph": analysis["symbol_graph"]},
            )
            syllabus = build_syllabus(analysis)
            analysis["syllabus"] = syllabus
            languages = analysis.get("languages") or {}
            primary = max(languages, key=languages.get) if languages else "Unknown"
            warning = scanned.get("warning")
            previous_shards = set((repo.get("source_shards") or {}).values())
            source_shards = upload_repository_sources(root, analysis["files"], repo_id)
            report_progress(
                repo_id,
                status="ready",
                repo_summary=None,
                stage="ready",
                analysis=analysis,
                file_count=len(analysis["files"]),
                analyzed_files=sum(1 for file in analysis["files"] if file.get("analyzed")),
                language=primary,
                warning=warning,
                analyzed_at=datetime.now(timezone.utc).isoformat(),
                source_shards=source_shards,
            )
            obsolete_shards = previous_shards - set(source_shards.values())
            if obsolete_shards:
                try:
                    delete_blob_paths(obsolete_shards)
                except Exception:  # noqa: BLE001 - the new analysis is already saved
                    logger.exception("Could not remove old source files for repository %s", repo_id)
        except RepositoryDeleted:
            logger.info("Repository %s was deleted while it was analyzed", repo_id)
            remove_tree(root.parent)
            delete_blob_paths(set(source_shards.values()))
        except Exception:  # noqa: BLE001 - surface analysis failures to the client
            logger.exception("Repository analysis failed for repository %s", repo_id)
            error = "Static analysis failed. Check the backend logs for details."
            store.update(repo_id, status="failed", stage="failed", error=error)
        # Keep local sources even after a failure, so the project can be analyzed again.
        # On Vercel this is a temporary copy.
        if settings.is_vercel:
            try:
                remove_tree(root.parent)
            except OSError:
                logger.warning("Could not remove temporary source files for repository %s", repo_id)
