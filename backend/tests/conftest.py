"""Test setup: a throwaway SQLite DB and mock AI. Env vars are set BEFORE the app is imported
(and they win over backend/.env, which is never overridden)."""
from __future__ import annotations

import os
import sys
import tempfile
import uuid
from pathlib import Path

import pytest

_tmp = Path(tempfile.mkdtemp(prefix="scamshield-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_tmp / 'test.db').as_posix()}"
os.environ["MOCK_AI"] = "1"
os.environ["ALLOW_DEMO_RESET"] = "1"
os.environ["IP_HASH_SECRET"] = "test-secret"
os.environ["COMMUNITY_MIN_DEVICES"] = "3"
os.environ["COMMUNITY_MIN_NETWORKS"] = "2"
os.environ["REPORTS_PER_DEVICE_PER_HOUR"] = "10"
os.environ["CORS_ORIGINS"] = "http://localhost:3000"
os.environ["ADMIN_TOKEN"] = ""

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402

from main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def fresh(client):
    """Reset DB to the seed and clear the rate limiter."""
    assert client.post("/demo/reset").status_code == 200
    return client


@pytest.fixture
def empty_db(client):
    """No seed data at all (for exact counting tests)."""
    from app.db import SessionLocal
    from app.services.community import reset_all

    with SessionLocal() as db:
        reset_all(db)
    return client


def device() -> dict[str, str]:
    return {"X-Device-Id": str(uuid.uuid4())}
