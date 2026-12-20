"""Test configuration.

Environment is prepared *before* the application is imported so tests run
against an isolated temporary database with throw-away random credentials.
No real credentials are read or required.
"""
import os
import secrets
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="finflow-tests-"))

ADMIN_EMAIL = "test.admin@example.com"
ADMIN_PASSWORD = "Aa1!" + secrets.token_urlsafe(12)
USER_PASSWORD = "Aa1!" + secrets.token_urlsafe(12)

os.environ.update(
    {
        "ENVIRONMENT": "testing",
        "DATABASE_URL": f"sqlite:///{(_TMP / 'test.db').as_posix()}",
        "AUTO_CREATE_TABLES": "true",
        "SECRET_KEY": secrets.token_urlsafe(48),
        "UPLOAD_DIR": str(_TMP / "receipts"),
        "ADMIN_NAME": "Test Administrator",
        "ADMIN_EMAIL": ADMIN_EMAIL,
        "ADMIN_PASSWORD": ADMIN_PASSWORD,
        "AUTO_SEED_ADMIN": "true",
        "ADMIN_SYNC_ON_STARTUP": "true",
        # never send real mail from tests
        "MAIL_USERNAME": "",
        "MAIL_PASSWORD": "",
        "RATE_LIMIT_PER_MINUTE": "100000",
        "AUTH_RATE_LIMIT_PER_MINUTE": "100000",
        "LOGIN_MAX_ATTEMPTS": "5",
        "BACKGROUND_JOBS_ENABLED": "false",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


def _login(client, email, password):
    response = client.post("/api/v1/auth/login", data={"username": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def admin_headers(client):
    return _login(client, ADMIN_EMAIL, ADMIN_PASSWORD)


@pytest.fixture
def make_user(client, admin_headers):
    """Create a user through the admin API and return (id, email, headers)."""
    import uuid

    def factory(role="EMPLOYEE", manager_id=None, name=None):
        email = f"{role.lower()}_{uuid.uuid4().hex[:8]}@example.com"
        created = client.post(
            "/api/v1/auth/users",
            headers=admin_headers,
            json={"name": name or f"Test {role.title()}", "email": email, "password": USER_PASSWORD, "role": role},
        )
        assert created.status_code == 200, created.text
        user_id = created.json()["id"]
        if manager_id:
            assigned = client.put(
                f"/api/v1/auth/employees/{user_id}/manager", headers=admin_headers, json={"manager_id": manager_id}
            )
            assert assigned.status_code == 200, assigned.text
        return user_id, email, _login(client, email, USER_PASSWORD)

    return factory


@pytest.fixture
def team(make_user):
    manager_id, _, manager_headers = make_user("MANAGER")
    employee_id, _, employee_headers = make_user("EMPLOYEE", manager_id=manager_id)
    return {
        "manager_id": manager_id,
        "manager": manager_headers,
        "employee_id": employee_id,
        "employee": employee_headers,
    }
