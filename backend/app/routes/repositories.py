from __future__ import annotations

import json
import logging
import tempfile
from collections import Counter
from pathlib import Path
from pathlib import PurePosixPath
from urllib.parse import quote

from fastapi import APIRouter, Depends, BackgroundTasks, File, HTTPException, Request, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from app.analyzers.comparison import compare_analyses
from app.analyzers.syllabus import build_syllabus
from app.config import settings
from app.limits import limit_imports, limit_uploads, upload_ticket
from app.sessions import creator, may_delete, session
from app.models.schemas import BlobUploadRequest, GitHubImportRequest, ImpactRequest
from app.services.analysis_service import create_repository, package_counts, package_names, run_analysis, run_job
from app.services.blob_storage import (
    BlobArchiveTooLargeError,
    delete_blob_paths,
    delete_repository_blobs,
    download_uploaded_archive,
    restore_repository_sources,
)
from app.services.github_service import import_github_repository, parse_github_url
from app.services.repository_files import read_repository_text
from app.services.zip_service import archive_commit, extract_sample, extract_zip
from app.store import store
from app.utils.filesystem import remove_tree
from app.utils.ids import new_id
from app.utils.secrets import contains_secret_pattern, is_secret_file, redact


router = APIRouter(prefix="/api/repositories", tags=["repositories"])
logger = logging.getLogger(__name__)

STAGE_LABELS = {
    "uploaded": "Waiting to analyze",
    "fetching": "Fetching GitHub repository",
    "extracting": "Extracting files",
    "scanning": "Scanning directory structure",
    "detecting_imports": "Detecting imports and dependencies",
    "identifying_entry_points": "Identifying entry points",
    "building_graph": "Building architecture graph",
    "ready": "Ready",
    "preparing_sources": "Preparing source files",
    "failed": "Failed",
}


@router.post("/upload/ticket", dependencies=[Depends(limit_uploads)])
def create_upload_ticket():
    return {"ticket": upload_ticket()}


@router.post("/upload", dependencies=[Depends(limit_imports)])
async def upload_repository(
    background_tasks: BackgroundTasks,
    created_by=Depends(creator),
    file: UploadFile = File(...),
):
    filename = file.filename or "repository.zip"
    if not filename.lower().endswith(".zip"):
        raise HTTPException(400, "Only ZIP archives are accepted.")
    repo_id = new_id()
    extract_dir = settings.storage_dir / repo_id / "extracted"
    extract_dir.parent.mkdir(parents=True, exist_ok=True)
    skipped: Counter[str] = Counter()
    try:
        extracted_files = await run_in_threadpool(extract_zip, file, extract_dir, skipped)
        commit = await run_in_threadpool(archive_commit, file.file)
        if not extracted_files:
            raise HTTPException(400, "No supported source or configuration text files were found.")
    except Exception:
        remove_tree(extract_dir.parent)
        raise
    finally:
        await file.close()
    name = Path(filename).stem
    repo = create_repository(
        name=name, extract_dir=extract_dir, repo_id=repo_id, source="zip", commit=commit, skipped=dict(skipped), **created_by
    )
    background_tasks.add_task(run_job, run_analysis, repo["id"])
    public = store.public(repo["id"])
    public["stage_label"] = STAGE_LABELS.get(public.get("stage") or "", public.get("stage"))
    return public


@router.post("/upload/blob", dependencies=[Depends(limit_imports)])
async def upload_blob_repository(
    payload: BlobUploadRequest,
    background_tasks: BackgroundTasks,
    created_by=Depends(creator),
):
    if not settings.is_vercel:
        raise HTTPException(404, "Direct Blob uploads are only configured for Vercel.")
    pathname = PurePosixPath(payload.pathname)
    if (
        pathname.is_absolute()
        or ".." in pathname.parts
        or len(pathname.parts) != 2
        or pathname.parts[0] != "uploads"
        or pathname.suffix.lower() != ".zip"
    ):
        raise HTTPException(400, "Invalid uploaded archive reference.")
    filename = PurePosixPath(payload.filename.replace("\\", "/")).name
    if not filename.lower().endswith(".zip"):
        raise HTTPException(400, "Only ZIP archives are accepted.")

    repo_id = new_id()
    extract_dir = settings.storage_dir / repo_id / "extracted"
    extract_dir.parent.mkdir(parents=True, exist_ok=True)
    skipped: Counter[str] = Counter()
    try:
        with tempfile.SpooledTemporaryFile(max_size=1024 * 1024, mode="w+b") as archive:
            await run_in_threadpool(
                download_uploaded_archive,
                str(pathname),
                archive,
                settings.max_upload_bytes,
            )
            upload = UploadFile(filename=filename, file=archive)
            try:
                extracted_files = await run_in_threadpool(extract_zip, upload, extract_dir, skipped)
                commit = await run_in_threadpool(archive_commit, archive)
            finally:
                await upload.close()
        if not extracted_files:
            raise HTTPException(400, "No supported source or configuration text files were found.")
        repo = create_repository(
            name=Path(filename).stem,
            extract_dir=extract_dir,
            repo_id=repo_id,
            source="zip",
            commit=commit,
            skipped=dict(skipped),
            **created_by,
        )
        store.update(repo_id, upload_blob_path=str(pathname))
        try:
            await run_in_threadpool(delete_blob_paths, {str(pathname)})
        except Exception:
            logger.exception("Could not remove uploaded ZIP blob for repository %s", repo_id)
        else:
            store.update(repo_id, upload_blob_path=None)
    except BlobArchiveTooLargeError as exc:
        remove_tree(extract_dir.parent)
        await _delete_uploaded_blob(str(pathname))
        raise HTTPException(413, f"Upload exceeds the {settings.max_upload_mb} MB archive limit.") from exc
    except FileNotFoundError as exc:
        remove_tree(extract_dir.parent)
        await _delete_uploaded_blob(str(pathname))
        raise HTTPException(404, str(exc)) from exc
    except HTTPException:
        remove_tree(extract_dir.parent)
        await _delete_uploaded_blob(str(pathname))
        raise
    except Exception:
        remove_tree(extract_dir.parent)
        await _delete_uploaded_blob(str(pathname))
        logger.exception("Could not retrieve or extract uploaded ZIP blob")
        raise HTTPException(502, "Could not retrieve or extract the uploaded ZIP archive.") from None

    background_tasks.add_task(run_job, run_analysis, repo["id"])
    public = store.public(repo["id"])
    public["stage_label"] = STAGE_LABELS.get(public.get("stage") or "", public.get("stage"))
    return public


@router.post("/import-github", dependencies=[Depends(limit_imports)])
async def import_from_github(
    payload: GitHubImportRequest,
    background_tasks: BackgroundTasks,
    created_by=Depends(creator),
    user=Depends(session),
):
    target = parse_github_url(payload.url, payload.ref)
    repo_id = new_id()
    extract_dir = settings.storage_dir / repo_id / "extracted"
    create_repository(
        name=target.repository,
        owner=target.owner,
        extract_dir=extract_dir,
        repo_id=repo_id,
        source="github",
        # Enough to try again if the import fails. The import replaces it with the plain link and the branch.
        source_url="/".join(["https://github.com", target.owner, target.repository, *(["tree", *map(quote, target.ref_path)] if target.ref_path else [])]),
        **created_by,
    )
    store.update(repo_id, status="analyzing", stage="fetching")
    background_tasks.add_task(
        run_job,
        import_github_repository,
        repo_id,
        target.owner,
        target.repository,
        target.ref_path,
        user["token"] if user else "",
    )
    public = store.public(repo_id)
    public["stage_label"] = STAGE_LABELS["fetching"]
    return public


@router.post("/sample", dependencies=[Depends(limit_imports)])
async def load_sample(background_tasks: BackgroundTasks, created_by=Depends(creator)):
    repo_id = new_id()
    extract_dir = settings.storage_dir / repo_id / "extracted"
    extract_sample(settings.sample_dir, extract_dir)
    repo = create_repository(name="HelixBoard", extract_dir=extract_dir, owner="unfold-demo", repo_id=repo_id, source="sample", **created_by)
    background_tasks.add_task(run_job, run_analysis, repo["id"])
    public = store.public(repo["id"])
    public["stage_label"] = STAGE_LABELS.get(public.get("stage") or "")
    return public


@router.get("")
async def list_repositories(user=Depends(session)):
    repos = store.list(user["account"] if user else None)
    for repo in repos:
        repo["stage_label"] = STAGE_LABELS.get(repo.get("stage") or "", repo.get("stage"))
    return repos


@router.get("/{repository_id}")
async def get_repository(repository_id: str):
    repo = store.public(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    repo["stage_label"] = STAGE_LABELS.get(repo.get("stage") or "", repo.get("stage"))
    return repo


@router.put("/{repository_id}/saved")
def save_repository(repository_id: str, saved: bool = True, user=Depends(session)):
    repo = store.get(repository_id)
    if not repo or repo.get("account_id") != (user["account"] if user else None):
        raise HTTPException(404, "Repository not found.")
    if repo["status"] != "ready":
        raise HTTPException(409, "Wait for analysis to finish before saving.")
    if not store.update(repository_id, saved=saved):
        raise HTTPException(404, "Repository not found.")
    return {"saved": saved}


@router.delete("/{repository_id}")
async def delete_repository(repository_id: str, request: Request):
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    if not may_delete(repo, request):
        raise HTTPException(403, "Only the browser that added this guest project can delete it.")
    extract = Path(repo["extract_dir"]).parent
    # A running job stops at its next step once the record is gone, and removes what it wrote.
    running = repo["status"] not in {"ready", "failed"}
    try:
        if settings.is_vercel:
            await run_in_threadpool(delete_repository_blobs, repo)
        if running:
            store.delete(repository_id)
        await run_in_threadpool(remove_tree, extract)
    except OSError as exc:
        if running:
            logger.warning("The running job of deleted repository %s still has to remove its files", repository_id)
            return {"ok": True}
        raise HTTPException(500, "Could not delete repository files.") from exc
    except Exception as exc:
        raise HTTPException(502, "Could not delete repository files from private storage.") from exc
    store.delete(repository_id)
    return {"ok": True}


@router.post("/{repository_id}/analyze", dependencies=[Depends(limit_imports)])
async def reanalyze(repository_id: str, background_tasks: BackgroundTasks):
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    if not Path(repo["extract_dir"]).is_dir():
        if not settings.is_vercel:
            raise HTTPException(409, "Repository source files are unavailable. Import or upload the repository again.")
        try:
            await run_in_threadpool(
                restore_repository_sources,
                repo,
                Path(repo["extract_dir"]),
            )
        except Exception as exc:
            raise HTTPException(502, "Could not restore repository source files from private storage.") from exc
    store.update(repository_id, status="analyzing", stage="scanning", error=None)
    background_tasks.add_task(run_job, run_analysis, repository_id)
    return store.public(repository_id)


@router.get("/{repository_id}/analysis")
async def analysis(repository_id: str):
    repo = _ready_repository(repository_id)
    data = repo["analysis"]
    return {
        "entry_points": data.get("entry_points"),
        "categories": data.get("categories"),
        "languages": data.get("languages"),
        "frameworks": data.get("frameworks"),
        "libraries": data.get("libraries"),
        "stats": data.get("graph", {}).get("stats"),
        "file_count": len(data.get("files") or []),
        "repo_summary": repo.get("repo_summary"),
        # Older projects have none of these until they are analyzed or imported again.
        "technology_files": data.get("technology_files") or {},
        "description": data.get("description"),
        "skipped": repo.get("skipped"),
    }


@router.get("/{repository_id}/compare")
def compare(repository_id: str, base: str, user=Depends(session)):
    """What changed from the version stored as base to this one."""
    # The guard of the router only checks the project in the path.
    if not store.visible(base, user["account"] if user else None):
        raise HTTPException(404, "Repository not found.")
    if base == repository_id:
        raise HTTPException(400, "Choose two different versions.")
    old, new = _ready_repository(base), _ready_repository(repository_id)
    return _stream_json({
        "base": store.public(base),
        **compare_analyses(old["analysis"], new["analysis"]),
    })


@router.get("/{repository_id}/packages")
def repository_packages(repository_id: str):
    repo = store.public(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    if repo["status"] != "ready" and repo["stage"] != "preparing_sources":
        raise HTTPException(409, "Repository analysis is not ready.")
    counts = store.stored_package_counts(repository_id)
    if counts is None:
        counts = package_counts(_require_ready(repository_id, allow_graph=True)["graph"]["nodes"])
    return counts


@router.get("/{repository_id}/graph")
async def graph(repository_id: str, mode: str = "files"):
    data = _require_ready(repository_id, allow_graph=True)
    if mode == "symbols":
        if "symbol_graph" not in data:
            raise HTTPException(409, "Reanalyze this repository to generate its function and class graph.")
        return _stream_json(data["symbol_graph"])
    if mode == "overview":
        return _stream_json(data["overview"])
    return _stream_json({**data["graph"], "packages": package_names(data["graph"]["nodes"])})


@router.get("/{repository_id}/files")
async def files(repository_id: str):
    data = _require_ready(repository_id)
    return _stream_json({"tree": data["tree"], "files": data["files"]})


@router.get("/{repository_id}/files/{file_id}")
async def file_detail(repository_id: str, file_id: str):
    view = store.file_view(repository_id, file_id)
    if not view:
        raise HTTPException(404, "Repository not found.")
    if view["status"] != "ready":
        raise HTTPException(409, f"Repository is not ready ({view['stage']}).")
    public = view["file"]
    if not public:
        raise HTTPException(404, "File not found.")
    try:
        content = read_repository_text(Path(view["extract_dir"]), public["path"])
    except OSError as exc:
        raise HTTPException(500, "Repository source file is unavailable.") from exc
    path = Path(public["path"])
    if is_secret_file(path) or contains_secret_pattern(content):
        content = redact(content)
        if is_secret_file(path):
            content = "[redacted: potential secret-bearing file]"
    return _stream_json({**public, "content": content, "summary": view["summary"]})


@router.post("/{repository_id}/impact")
async def impact(repository_id: str, payload: ImpactRequest):
    data = _require_ready(repository_id)
    file_id = payload.file_id
    public = next((item for item in data["files"] if item["id"] == file_id), None)
    if not public:
        raise HTTPException(404, "File not found.")
    inbound = data.get("inbound") or {}
    outbound = data.get("outbound") or {}
    by_id = {item["id"]: item for item in data["files"]}

    def paths(ids: list[str]) -> list[dict]:
        result = []
        for fid in ids:
            item = by_id.get(fid)
            if item:
                result.append({"id": item["id"], "path": item["path"], "name": item["name"], "category": item["category"]})
        return result

    direct_dependents = inbound.get(file_id, [])
    indirect: set[str] = set()
    stack = list(direct_dependents)
    seen = set(direct_dependents)
    while stack:
        current = stack.pop()
        for parent in inbound.get(current, []):
            if parent not in seen and parent != file_id:
                seen.add(parent)
                indirect.add(parent)
                stack.append(parent)
    return {
        "file": public,
        "direct_dependents": paths(direct_dependents),
        "indirect_dependents": paths(sorted(indirect)),
        "direct_dependencies": paths(outbound.get(file_id, [])),
        "note": "Direct dependents import this file. Indirect dependents are files that import those dependents. This is static import impact, not a runtime call graph.",
    }


@router.get("/{repository_id}/syllabus")
async def syllabus(repository_id: str):
    repo = _ready_repository(repository_id)
    data = repo["analysis"]
    progress = repo.get("syllabus_progress") or {}
    sections = []
    for section in build_syllabus(data):
        sections.append({**section, "completed": bool(progress.get(section["id"]))})
    return {"sections": sections}


@router.post("/{repository_id}/syllabus/{section_id}/toggle")
async def toggle_syllabus(repository_id: str, section_id: str):
    repo = _ready_repository(repository_id)
    if section_id not in {step["id"] for step in build_syllabus(repo["analysis"])}:
        raise HTTPException(404, "Step not found.")
    progress = dict(repo.get("syllabus_progress") or {})
    progress[section_id] = not progress.get(section_id, False)
    store.update(repository_id, syllabus_progress=progress)
    return {"id": section_id, "completed": progress[section_id]}


@router.delete("/{repository_id}/syllabus/progress")
async def reset_syllabus(repository_id: str):
    _ready_repository(repository_id)
    store.update(repository_id, syllabus_progress={})
    return {"ok": True}


def _stream_json(data: dict) -> StreamingResponse:
    """Vercel rejects answers over 4.5 MB unless they are streamed."""
    # PostgreSQL returns dates as datetime objects.
    body = json.dumps(data, default=jsonable_encoder).encode()
    size = 1024 * 1024
    return StreamingResponse((body[i : i + size] for i in range(0, len(body), size)), media_type="application/json")


def _require_ready(repository_id: str, allow_graph: bool = False) -> dict:
    return _ready_repository(repository_id, allow_graph)["analysis"]


def _ready_repository(repository_id: str, allow_graph: bool = False) -> dict:
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    graph_available = allow_graph and repo.get("stage") == "preparing_sources"
    if (repo["status"] != "ready" and not graph_available) or not repo.get("analysis"):
        raise HTTPException(409, f"Repository is not ready ({repo.get('stage')}).")
    return repo


async def _delete_uploaded_blob(pathname: str) -> None:
    try:
        await run_in_threadpool(delete_blob_paths, {pathname})
    except Exception:
        logger.exception("Could not remove rejected uploaded ZIP blob")
