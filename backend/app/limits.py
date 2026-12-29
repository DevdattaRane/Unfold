import base64
import hashlib
import hmac
import os
import time
from threading import Lock

from fastapi import Depends, HTTPException, Request

from app.config import settings
from app.database import get_pool
from app.sessions import session

TICKET_SECONDS = 10 * 60
_lock = Lock()
_counts: dict[str, tuple[int, int]] = {}


def _count(key: str) -> int:
    """Count one use of the key and return its total for the current hour."""
    hour = int(time.time()) // 3600
    pool = get_pool()
    if pool is None:
        with _lock:
            for old in [item for item, (seen, _) in _counts.items() if seen != hour]:
                del _counts[old]
            _counts[key] = (hour, _counts.get(key, (hour, 0))[1] + 1)
            return _counts[key][1]
    with pool.connection() as connection:
        count = connection.execute(
            """
            INSERT INTO usage_limits (key, hour, count) VALUES (%s, %s, 1)
            ON CONFLICT (key) DO UPDATE
            SET count = CASE WHEN usage_limits.hour = EXCLUDED.hour THEN usage_limits.count + 1 ELSE 1 END,
                hour = EXCLUDED.hour
            RETURNING count
            """,
            (key, hour),
        ).fetchone()[0]
        if count == 1:
            connection.execute("DELETE FROM usage_limits WHERE hour < %s", (hour,))
        return count


def _limit(kind: str, setting: str):
    def check(request: Request, user=Depends(session)) -> None:
        # Vercel sets x-real-ip itself. Elsewhere a client could send any value.
        address = request.headers.get("x-real-ip") if settings.is_vercel else None
        who = user["account"] if user else address or (request.client.host if request.client else "unknown")
        key = hashlib.sha256(f"{kind}:{who}".encode()).hexdigest()
        if _count(key) > getattr(settings, setting):
            raise HTTPException(429, "You have reached the hourly limit. Try again later.", headers={"Retry-After": "3600"})

    return check


limit_imports = _limit("import", "imports_per_hour")
limit_uploads = _limit("upload", "imports_per_hour")
limit_ai = _limit("ai", "ai_requests_per_hour")


def upload_ticket() -> str:
    """Short-lived proof for the blob-upload service, signed with the token both services share."""
    secret = os.getenv("BLOB_READ_WRITE_TOKEN", "")
    if not secret:
        raise HTTPException(503, "Large ZIP uploads are not configured.")
    expires = str(int(time.time()) + TICKET_SECONDS)
    signature = hmac.new(secret.encode(), f"unfold-upload:{expires}".encode(), hashlib.sha256).digest()
    return f"{expires}.{base64.urlsafe_b64encode(signature).decode().rstrip('=')}"
