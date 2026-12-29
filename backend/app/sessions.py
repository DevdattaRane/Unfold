import hashlib
import os
import secrets
import sqlite3
import time
from contextlib import closing

from fastapi import Depends, HTTPException, Request, Response

from app.config import settings
from app.database import get_pool

COOKIE = "unfold_session"
LIFETIME = 8 * 60 * 60
GUEST_COOKIE = "unfold_guest"
GUEST_LIFETIME = 365 * 24 * 60 * 60


def key_of(value):
    return hashlib.sha256(value.encode()).hexdigest()


def _local_connection():
    path = settings.storage_dir / "sessions.sqlite3"
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor = os.open(path, os.O_CREAT | os.O_RDWR, 0o600)
    os.close(descriptor)
    os.chmod(path, 0o600)
    connection = sqlite3.connect(path, timeout=5)
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS login_sessions (
            id TEXT PRIMARY KEY,
            account TEXT NOT NULL,
            name TEXT NOT NULL,
            token TEXT NOT NULL,
            expires INTEGER NOT NULL
        )
        """
    )
    return connection


def issue(account, name, token):
    value = secrets.token_urlsafe(32)
    key = key_of(value)
    expires = int(time.time()) + LIFETIME
    pool = get_pool()
    if pool is None:
        with closing(_local_connection()) as conn, conn:
            conn.execute("DELETE FROM login_sessions WHERE expires <= ?", (int(time.time()),))
            conn.execute(
                "INSERT INTO login_sessions (id, account, name, token, expires) VALUES (?, ?, ?, ?, ?)",
                (key, account, name, token, expires),
            )
    else:
        with pool.connection() as conn:
            conn.execute("DELETE FROM login_sessions WHERE expires <= %s", (int(time.time()),))
            conn.execute("INSERT INTO login_sessions (id, account, name, token, expires) VALUES (%s,%s,%s,%s,%s)",
                         (key, account, name, token, expires))
    return value


def revoke(value):
    if not value:
        return
    key = key_of(value)
    pool = get_pool()
    if pool is None:
        with closing(_local_connection()) as conn, conn:
            conn.execute("DELETE FROM login_sessions WHERE id = ?", (key,))
    else:
        with pool.connection() as conn:
            conn.execute("DELETE FROM login_sessions WHERE id = %s", (key,))


def session(request: Request):
    value = request.cookies.get(COOKIE)
    if not value:
        return None
    key = key_of(value)
    pool = get_pool()
    if pool is None:
        with closing(_local_connection()) as conn, conn:
            row = conn.execute(
                "SELECT account, name, token, expires FROM login_sessions WHERE id = ?",
                (key,),
            ).fetchone()
            if row and row[3] <= time.time():
                conn.execute("DELETE FROM login_sessions WHERE id = ?", (key,))
                row = None
    else:
        with pool.connection() as conn:
            row = conn.execute("SELECT account, name, token, expires FROM login_sessions WHERE id = %s", (key,)).fetchone()
    if row and row[3] > time.time():
        return {"account": row[0], "name": row[1], "token": row[2]}
    return None


def _remember_guest(response: Response, value: str) -> None:
    response.set_cookie(
        GUEST_COOKIE, value, max_age=GUEST_LIFETIME, httponly=True, samesite="lax", path="/api",
        secure=(settings.oauth_api_origin or settings.app_origin).startswith("https://"),
    )


def creator(request: Request, response: Response, user=Depends(session)):
    """Who a new repository belongs to: the account, or the browser of a guest."""
    if user:
        return {"account_id": user["account"]}
    value = request.cookies.get(GUEST_COOKIE) or secrets.token_urlsafe(32)
    _remember_guest(response, value)
    return {"account_id": None, "guest_id": key_of(value)}


def viewer(request: Request, user=Depends(session)):
    """Whose repositories this request may use. The store takes both values."""
    if user:
        return {"account": user["account"]}
    value = request.cookies.get(GUEST_COOKIE)
    return {"guest": key_of(value) if value else None}


def keep_guest(request: Request, response: Response, user=Depends(session)):
    """The cookie is the only key to the projects of a guest, so it must not expire while it is used."""
    value = request.cookies.get(GUEST_COOKIE)
    if value and not user:
        _remember_guest(response, value)


def check_origin(request: Request):
    origin = request.headers.get("origin")
    if request.method not in {"GET", "HEAD", "OPTIONS"} and origin and origin != settings.app_origin.rstrip("/") and origin not in settings.cors_origin_list:
        raise HTTPException(403, "Unexpected request origin.")
