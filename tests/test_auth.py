import uuid
import re

import pytest
from tests.conftest import ADMIN_EMAIL, USER_PASSWORD


@pytest.fixture(autouse=True)
def configured_test_mail(monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "MAIL_USERNAME", "test-sender@example.com")
    monkeypatch.setattr(settings, "MAIL_PASSWORD", "test-password")

    async def fake_reset_email(*_args, **_kwargs):
        return True

    monkeypatch.setattr("app.api.v1.auth.send_reset_email", fake_reset_email)


def _register(client, role="EMPLOYEE", email=None):
    email = email or f"user_{uuid.uuid4().hex[:8]}@example.com"
    response = client.post(
        "/api/v1/auth/register",
        json={"name": "Test User", "email": email, "password": USER_PASSWORD, "role": role},
    )
    return email, response


def _queued_verification_token(email):
    from app.db.database import SessionLocal
    from app.models.misc import EmailOutbox

    db = SessionLocal()
    try:
        message = db.query(EmailOutbox).filter(EmailOutbox.to_email == email).order_by(EmailOutbox.created_at.desc()).first()
        assert message is not None
        token = re.search(r"/verify-email/([^\"&]+)", message.html)
        assert token is not None
        return token.group(1)
    finally:
        db.close()


def test_register_and_login(client):
    email, response = _register(client)
    assert response.status_code == 200
    blocked = client.post("/api/v1/auth/login", data={"username": email, "password": USER_PASSWORD})
    assert blocked.status_code == 403
    assert "verify" in blocked.json()["detail"].lower()
    verified = client.post("/api/v1/auth/verify-email", json={"token": _queued_verification_token(email)})
    assert verified.status_code == 200
    login = client.post("/api/v1/auth/login", data={"username": email, "password": USER_PASSWORD})
    assert login.status_code == 200
    assert login.json()["role"] == "EMPLOYEE"
    assert client.post("/api/v1/auth/verify-email", json={"token": _queued_verification_token(email)}).status_code == 400


def test_registration_requires_configured_email(client, monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "MAIL_USERNAME", "")
    monkeypatch.setattr(settings, "MAIL_PASSWORD", "")
    _, response = _register(client)
    assert response.status_code == 503


def test_unverified_user_can_request_another_verification_email(client):
    email, response = _register(client)
    assert response.status_code == 200
    resent = client.post("/api/v1/auth/resend-verification", json={"email": email})
    assert resent.status_code == 200
    verified = client.post("/api/v1/auth/verify-email", json={"token": _queued_verification_token(email)})
    assert verified.status_code == 200


def test_admin_cannot_self_register(client):
    _, response = _register(client, role="ADMIN")
    assert response.status_code == 403


def test_duplicate_registration_is_rejected(client):
    email, _ = _register(client)
    _, again = _register(client, email=email.upper())
    assert again.status_code == 400


def test_weak_password_rejected(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"name": "Weak", "email": "weak@example.com", "password": "password", "role": "EMPLOYEE"},
    )
    assert response.status_code == 422


def test_wrong_password_and_unknown_user_share_one_message(client):
    email, _ = _register(client)
    wrong = client.post("/api/v1/auth/login", data={"username": email, "password": "Wrong#Pass1"})
    unknown = client.post("/api/v1/auth/login", data={"username": "nobody@example.com", "password": "Wrong#Pass1"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_account_locks_after_repeated_failures(client):
    email, _ = _register(client)
    for _ in range(5):
        assert client.post("/api/v1/auth/login", data={"username": email, "password": "Nope#Pass1"}).status_code == 401
    locked = client.post("/api/v1/auth/login", data={"username": email, "password": USER_PASSWORD})
    assert locked.status_code == 429


def test_deactivated_user_token_stops_working(client, make_user, admin_headers):
    user_id, _, headers = make_user()
    assert client.get("/api/v1/auth/profile", headers=headers).status_code == 200
    client.patch(f"/api/v1/auth/users/{user_id}/status", params={"is_active": False}, headers=admin_headers)
    assert client.get("/api/v1/auth/profile", headers=headers).status_code == 401


def test_profile_password_change_requires_current_password(client, make_user):
    _, email, headers = make_user()
    new_password = "N3w!" + uuid.uuid4().hex[:8]
    missing = client.put("/api/v1/auth/profile", headers=headers, json={"name": "Renamed", "password": new_password})
    assert missing.status_code == 422
    wrong = client.put(
        "/api/v1/auth/profile",
        headers=headers,
        json={"name": "Renamed", "password": new_password, "current_password": "Bad#Pass123"},
    )
    assert wrong.status_code == 400
    ok = client.put(
        "/api/v1/auth/profile",
        headers=headers,
        json={"name": "Renamed", "password": new_password, "current_password": USER_PASSWORD},
    )
    assert ok.status_code == 200
    assert client.post("/api/v1/auth/login", data={"username": email, "password": new_password}).status_code == 200


def test_reset_token_is_single_use(client):
    from app.core.security import create_reset_token
    from app.db.database import SessionLocal
    from app.models.user import User

    email, _ = _register(client)
    verified = client.post(
        "/api/v1/auth/verify-email",
        json={"token": _queued_verification_token(email)},
    )
    assert verified.status_code == 200
    db = SessionLocal()
    try:
        token = create_reset_token(email, db.query(User).filter(User.email == email).one().password_hash)
    finally:
        db.close()
    new_password = "R3set!" + uuid.uuid4().hex[:8]
    body = {"token": token, "password": new_password, "confirm_password": new_password}
    assert client.post("/api/v1/auth/reset-password", json=body).status_code == 200
    assert client.post("/api/v1/auth/reset-password", json=body).status_code == 400
    assert client.post("/api/v1/auth/login", data={"username": email, "password": new_password}).status_code == 200


def test_forgot_password_never_reveals_account_existence(client):
    known, _ = _register(client)
    a = client.post("/api/v1/auth/forgot-password", json={"email": known})
    b = client.post("/api/v1/auth/forgot-password", json={"email": "ghost@example.com"})
    assert a.status_code == b.status_code == 200
    assert a.json() == b.json()


def test_forgot_password_reports_missing_email_configuration(client, monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "MAIL_USERNAME", "")
    monkeypatch.setattr(settings, "MAIL_PASSWORD", "")
    response = client.post("/api/v1/auth/forgot-password", json={"email": "person@example.com"})
    assert response.status_code == 503


def test_access_token_cannot_be_used_as_reset_token(client, admin_headers):
    token = admin_headers["Authorization"].split()[1]
    response = client.post(
        "/api/v1/auth/reset-password",
        json={"token": token, "password": USER_PASSWORD, "confirm_password": USER_PASSWORD},
    )
    assert response.status_code == 400


def test_admin_account_is_protected(client, admin_headers):
    from app.db.database import SessionLocal
    from app.models.user import User

    db = SessionLocal()
    admin_id = db.query(User).filter(User.email == ADMIN_EMAIL).one().id
    db.close()
    assert client.patch(f"/api/v1/auth/users/{admin_id}/status", params={"is_active": False}, headers=admin_headers).status_code == 403
    assert client.delete("/api/v1/auth/profile", headers=admin_headers).status_code == 403


def test_admin_only_routes_reject_other_roles(client, team):
    assert client.get("/api/v1/auth/users", headers=team["manager"]).status_code == 403
    assert client.get("/api/v1/audit", headers=team["employee"]).status_code == 403
    assert client.get("/api/v1/dashboard", headers=team["manager"]).status_code == 403


def test_manager_team_limit_is_enforced(client, make_user, admin_headers):
    manager_id, _, _ = make_user("MANAGER")
    for _ in range(10):
        make_user("EMPLOYEE", manager_id=manager_id)
    extra_id, _, _ = make_user("EMPLOYEE")
    response = client.put(
        f"/api/v1/auth/employees/{extra_id}/manager", headers=admin_headers, json={"manager_id": manager_id}
    )
    assert response.status_code == 409


def test_user_directory_filters(client, admin_headers, make_user):
    make_user("MANAGER", name="Zelda Filterable")
    result = client.get("/api/v1/auth/users", params={"q": "zelda filterable", "role": "MANAGER"}, headers=admin_headers)
    assert result.status_code == 200
    assert [u["name"] for u in result.json()] == ["Zelda Filterable"]
