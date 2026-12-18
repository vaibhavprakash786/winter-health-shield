import sqlite3
from contextlib import closing

import accounts
import pytest


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(accounts, "STORE", tmp_path)
    monkeypatch.setattr(accounts, "DB", tmp_path / "test.sqlite3")
    accounts.initialize()


def login(email, action="register"):
    state, cookie = accounts.request(
        "/api/" + action, {"name": "Test", "email": email, "password": "test-only-pass"}, ""
    )
    assert "HttpOnly" in cookie and "SameSite=Strict" in cookie
    return state, cookie.split(";")[0]


def test_persistence_logout_and_account_isolation():
    email = "one@example.com"
    _, first = login(email)
    profile = dict(
        accountEmail=email,
        name="Walker",
        age=66,
        city="Pune",
        conditions=[],
        activity="Morning",
        notifications={"enabled": False},
    )
    accounts.request("/api/profile", profile, first)
    other, second = login("two@example.com")
    assert other["profile"] is None
    with pytest.raises(accounts.AccountError, match="Account changed"):
        accounts.request("/api/profile", profile, second)
    accounts.request("/api/logout", {}, first)
    with pytest.raises(accounts.AccountError, match="log in"):
        accounts.request("/api/advisories", {}, first)
    accounts.initialize()
    restored, _ = login(email, "login")
    assert restored["profile"]["city"] == "Pune"
    with closing(sqlite3.connect(accounts.DB)) as db:
        salts = db.execute("SELECT DISTINCT salt FROM users").fetchall()
        assert len(salts) == 2


def test_duplicate_account_expiry_and_consent(monkeypatch):
    email = "local@example.com"
    _, cookie = login(email)
    with pytest.raises(accounts.AccountError, match="already exists"):
        login(email.upper())
    with pytest.raises(accounts.AccountError, match="Consent"):
        accounts.request(
            "/api/profile",
            {"accountEmail": email, "age": 70, "notifications": {"enabled": True}},
            cookie,
        )
    now = accounts.time.time()
    monkeypatch.setattr(accounts.time, "time", lambda: now + accounts.TTL + 1)
    assert accounts.request("/api/session", {}, cookie)[0]["session"] is None
    with pytest.raises(accounts.AccountError, match="log in"):
        accounts.request("/api/profile", {}, cookie)
