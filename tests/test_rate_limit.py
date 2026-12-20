from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.rate_limit import RateLimitMiddleware


def _app(limit, auth_limit):
    app = FastAPI()
    app.add_middleware(RateLimitMiddleware, limit=limit, auth_limit=auth_limit)

    @app.get("/ping")
    def ping():
        return {"ok": True}

    @app.post("/api/v1/auth/login")
    def login():
        return {"ok": True}

    return TestClient(app)


def test_general_limit_returns_429_with_retry_after():
    client = _app(limit=3, auth_limit=100)
    assert [client.get("/ping").status_code for _ in range(3)] == [200, 200, 200]
    blocked = client.get("/ping")
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) >= 1
    assert "detail" in blocked.json()


def test_auth_endpoints_have_a_stricter_bucket():
    client = _app(limit=100, auth_limit=2)
    assert client.post("/api/v1/auth/login").status_code == 200
    assert client.post("/api/v1/auth/login").status_code == 200
    assert client.post("/api/v1/auth/login").status_code == 429
    assert client.get("/ping").status_code == 200
