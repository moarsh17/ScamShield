"""A bad boot must not leave tables missing, and a crash must still be readable by the browser (CORS)."""

from sqlalchemy import inspect, text

import app.db as dbmod
import app.routers.meta as meta

ORIGIN = "http://localhost:3000"  # in CORS_ORIGINS (conftest)


def _forget_tables(monkeypatch):
    monkeypatch.setattr(dbmod, "_tables_ready", False)
    monkeypatch.setattr(dbmod, "_last_attempt", 0.0)


def test_missing_table_is_recreated_on_next_request(client, monkeypatch):
    # Simulate "startup couldn't create feedback": drop it and forget that init ran.
    with dbmod.engine.begin() as conn:
        conn.execute(text("DROP TABLE feedback"))
    _forget_tables(monkeypatch)
    assert "feedback" not in inspect(dbmod.engine).get_table_names()

    r = client.delete("/me", headers={"X-Device-Id": "00000000-0000-4000-8000-0000000000aa"})
    assert r.status_code == 200, r.text
    assert r.json()["deleted_feedback"] == 0
    assert "feedback" in inspect(dbmod.engine).get_table_names()


def test_health_reports_error_while_tables_cant_be_created(client, monkeypatch):
    _forget_tables(monkeypatch)

    def boom():
        raise RuntimeError("db timed out")

    monkeypatch.setattr(dbmod, "init_db", boom)
    assert client.get("/health").json()["db"] == "error"


def test_health_retries_at_most_every_few_seconds(client, monkeypatch):
    _forget_tables(monkeypatch)
    calls = []
    monkeypatch.setattr(dbmod, "init_db", lambda: calls.append(1) or (_ for _ in ()).throw(RuntimeError("down")))
    client.get("/health")
    client.get("/health")
    assert len(calls) == 1  # the second call is inside RETRY_EVERY_SECONDS


def test_unexpected_error_is_json_with_cors_headers(client, monkeypatch):
    def boom():
        raise RuntimeError("unexpected")

    monkeypatch.setattr(meta, "get_pack", boom)
    r = client.get("/health", headers={"Origin": ORIGIN})
    assert r.status_code == 500
    assert r.json() == {"detail": "Something went wrong on our side. Please try again."}
    assert r.headers.get("access-control-allow-origin") == ORIGIN
