"""Local accounts. The database lives outside the project and the served directory."""

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import time
from contextlib import closing
from http.cookies import SimpleCookie
from pathlib import Path
from threading import BoundedSemaphore

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.validation import AccountError, label, validate_profile, email_address

STORE = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "WinterHeartShield"
DB = STORE / "accounts.sqlite3"
TTL = 12 * 3600
LIMIT = BoundedSemaphore(2)


def initialize():
    STORE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
              email TEXT PRIMARY KEY, name TEXT NOT NULL, salt BLOB NOT NULL,
              digest BLOB NOT NULL, profile TEXT
            );
            CREATE TABLE IF NOT EXISTS sessions (
              token BLOB PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS attempts (email TEXT, at INTEGER);
        """)


def token_hash(token):
    return hashlib.sha256(token.encode()).digest()


def password_hash(password, salt):
    with LIMIT:
        return hashlib.scrypt(
            password.encode(), salt=salt, n=131072, r=8, p=1, maxmem=256 * 1024 * 1024
        )


def request(path, data, cookies):
    now = int(time.time())
    jar = SimpleCookie(cookies)
    token = token_hash(jar["whs"].value if "whs" in jar else "")
    cookie = None
    with closing(sqlite3.connect(DB, timeout=10)) as db, db:
        db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
        if path == "/api/logout":
            db.execute("DELETE FROM sessions WHERE token=?", (token,))
            return {}, "whs=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/"
        if path in ("/api/register", "/api/login"):
            email = email_address(data.get("email"))
            password = data.get("password")
            if (
                not isinstance(password, str)
                or not 8 <= len(password.strip()) <= 256
                or len(password) > 256
            ):
                raise AccountError(400, "Use a password of 8 to 256 characters.")
            db.execute("DELETE FROM attempts WHERE at<=?", (now - 300,))
            if (
                db.execute("SELECT count(*) FROM attempts WHERE email=?", (email,)).fetchone()[0]
                >= 8
            ):
                raise AccountError(429, "Too many attempts. Try again in five minutes.")
            db.execute("INSERT INTO attempts VALUES (?,?)", (email, now))
            db.commit()
            row = db.execute("SELECT salt,digest FROM users WHERE email=?", (email,)).fetchone()
            salt = row[0] if row else secrets.token_bytes(16)
            digest = password_hash(password, salt)
            if path == "/api/register":
                try:
                    db.execute(
                        "INSERT INTO users VALUES (?,?,?,?,NULL)",
                        (email, label(data.get("name")), salt, digest),
                    )
                except sqlite3.IntegrityError as exc:
                    raise AccountError(409, "Account already exists. Log in instead.") from exc
            elif not row or not hmac.compare_digest(row[1], digest):
                raise AccountError(401, "Incorrect email or password.")
            db.execute("DELETE FROM attempts WHERE email=?", (email,))
            db.execute("DELETE FROM sessions WHERE token=?", (token,))
            secret = secrets.token_urlsafe(32)
            token = token_hash(secret)
            db.execute("INSERT INTO sessions VALUES (?,?,?)", (token, email, now + TTL))
            cookie = f"whs={secret}; Max-Age={TTL}; HttpOnly; SameSite=Strict; Path=/"
        row = db.execute(
            "SELECT email,name,profile FROM users JOIN sessions USING(email) "
            "WHERE token=? AND expires>?",
            (token, now),
        ).fetchone()
        if not row:
            if path == "/api/session":
                return {"session": None, "profile": None}, None
            raise AccountError(401, "Please log in again.")
        email, name, raw = row
        profile = json.loads(raw) if raw else None
        if path == "/api/profile":
            if data.get("accountEmail") != email:
                raise AccountError(409, "Account changed. Reload before editing this profile.")
            profile = validate_profile(data)
            name = profile["name"]
            db.execute(
                "UPDATE users SET name=?,profile=? WHERE email=?",
                (name, json.dumps(profile), email),
            )
        return {"session": {"name": name, "email": email}, "profile": profile}, cookie
