
from backend.history import get_history, save_advisory


def sample_advisory():
    return {
        "meta": {
            "simulated": False,
            "freshness": "recent",
            "city": "Patna",
            "clock": "2026-12-19T17:00:00+05:30",
        },
        "advisory": {
            "id": "TEST-001",
            "title": "Cold weather advisory",
            "level": "Caution",
            "start": "2026-12-20T06:00:00+05:30",
            "end": "2026-12-20T10:00:00+05:30",
        },
    }


def test_save_and_retrieve(tmp_path):
    db = tmp_path / "test.sqlite3"

    save_advisory(db, "demo@example.com", sample_advisory())

    records = get_history(db, "demo@example.com")

    assert len(records) == 1
    assert records[0]["city"] == "Patna"


def test_no_duplicates(tmp_path):
    db = tmp_path / "test.sqlite3"

    save_advisory(db, "demo@example.com", sample_advisory())
    save_advisory(db, "demo@example.com", sample_advisory())

    assert len(get_history(db, "demo@example.com")) == 1


def test_user_isolation(tmp_path):
    db = tmp_path / "test.sqlite3"

    save_advisory(db, "user1@example.com", sample_advisory())

    assert get_history(db, "user2@example.com") == []


def test_ignore_simulated_data(tmp_path):
    db = tmp_path / "test.sqlite3"

    payload = sample_advisory()
    payload["meta"]["simulated"] = True

    save_advisory(db, "demo@example.com", payload)

    assert get_history(db, "demo@example.com") == []
