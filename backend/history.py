
import sqlite3
from contextlib import closing


def initialize(db_path):
    with closing(sqlite3.connect(db_path)) as db, db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS advisory_history (
                account_email TEXT NOT NULL,
                advisory_id TEXT NOT NULL,
                city TEXT NOT NULL,
                title TEXT NOT NULL,
                level TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                recorded_at TEXT NOT NULL,
                PRIMARY KEY (account_email, advisory_id)
            )
        """)


def save_advisory(db_path, email, payload):
    meta = payload.get("meta", {})
    advisory = payload.get("advisory")

    if (
        meta.get("simulated") is not False
        or meta.get("freshness") != "recent"
        or not advisory
    ):
        return

    initialize(db_path)

    with closing(sqlite3.connect(db_path)) as db, db:
        db.execute("""
            INSERT OR REPLACE INTO advisory_history
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            email,
            advisory["id"],
            meta["city"],
            advisory["title"],
            advisory["level"],
            advisory["start"],
            advisory["end"],
            meta["clock"],
        ))


def get_history(db_path, email):
    initialize(db_path)

    with closing(sqlite3.connect(db_path)) as db:
        db.row_factory = sqlite3.Row

        rows = db.execute("""
            SELECT advisory_id, city, title, level,
                   start_time, end_time, recorded_at
            FROM advisory_history
            WHERE account_email = ?
            ORDER BY recorded_at DESC
            LIMIT 20
        """, (email,)).fetchall()

        return [dict(row) for row in rows]
