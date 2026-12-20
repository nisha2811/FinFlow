"""Regression tests for the administrator seeding problem.

The old bootstrap only created an administrator when none existed and never
updated an existing one, so credentials in .env could not log in against a
database seeded earlier with a different password.
"""
from sqlalchemy import func

from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.db.database import SessionLocal
from app.models.user import User
from app.services.admin_bootstrap import ensure_single_admin, password_issues
from tests.conftest import ADMIN_EMAIL, ADMIN_PASSWORD


def _admin(db):
    return db.query(User).filter(User.role == "ADMIN").one()


def test_admin_is_seeded_from_env_and_can_log_in(client):
    response = client.post("/api/v1/auth/login", data={"username": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert response.status_code == 200
    assert response.json()["role"] == "ADMIN"


def test_admin_email_login_is_case_insensitive(client):
    response = client.post(
        "/api/v1/auth/login", data={"username": ADMIN_EMAIL.upper(), "password": ADMIN_PASSWORD}
    )
    assert response.status_code == 200


def test_existing_admin_is_resynced_when_env_password_changes(client, monkeypatch):
    db = SessionLocal()
    try:
        admin = _admin(db)
        admin.password_hash = hash_password("Stale#Password1")  # simulates an old seed
        db.commit()
        assert not verify_password(ADMIN_PASSWORD, _admin(db).password_hash)

        ensure_single_admin(db)

        assert verify_password(ADMIN_PASSWORD, _admin(db).password_hash)
    finally:
        db.close()
    assert client.post(
        "/api/v1/auth/login", data={"username": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
    ).status_code == 200


def test_seeding_is_idempotent_and_keeps_a_single_admin(client):
    db = SessionLocal()
    try:
        for _ in range(3):
            ensure_single_admin(db)
        assert db.query(User).filter(User.role == "ADMIN").count() == 1
    finally:
        db.close()


def test_seed_clears_a_locked_admin(client):
    from app.core.time import utcnow
    from datetime import timedelta

    db = SessionLocal()
    try:
        admin = _admin(db)
        admin.locked_until = utcnow() + timedelta(hours=1)
        admin.failed_login_attempts = 4
        db.commit()
        ensure_single_admin(db)
        admin = _admin(db)
        assert admin.locked_until is None and admin.failed_login_attempts == 0
    finally:
        db.close()


def test_duplicate_admins_are_repaired(client):
    """A legacy database with two ADMIN rows is repaired down to one."""
    import uuid
    from sqlalchemy import text

    db = SessionLocal()
    try:
        # Legacy databases pre-date the single-admin unique index; drop it to
        # reproduce that state, then restore it afterwards.
        db.execute(text("DROP INDEX IF EXISTS uq_users_single_admin"))
        db.commit()
        legacy = User(
            id=str(uuid.uuid4()), name="Legacy Admin", email="legacy.admin@example.com",
            password_hash=hash_password("Legacy#Pass1"), role="ADMIN", is_active=True,
        )
        db.add(legacy)
        db.commit()
        assert db.query(User).filter(User.role == "ADMIN").count() == 2

        ensure_single_admin(db)

        assert db.query(User).filter(User.role == "ADMIN").count() == 1
        assert _admin(db).email == ADMIN_EMAIL  # the .env administrator wins
        demoted = db.query(User).filter(User.email == "legacy.admin@example.com").one()
        assert demoted.role == "EMPLOYEE" and demoted.is_active is False
    finally:
        db.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_users_single_admin ON users (role) WHERE role = 'ADMIN'"))
        db.commit()
        db.close()


def test_no_default_credentials_in_settings_source():
    import inspect
    from app.core import config

    source = inspect.getsource(config)
    assert "FinFlow@Admin" not in source
    assert "admin@finflow.local" not in source


def test_password_strength_helper():
    assert password_issues("short")
    assert password_issues("Str0ng!Passw0rd") == []
    assert settings.ADMIN_EMAIL == ADMIN_EMAIL


def test_production_rejects_short_secret_key():
    import pytest
    from app.core.config import Settings

    with pytest.raises(ValueError):
        Settings(ENVIRONMENT="production", SECRET_KEY="too-short", _env_file=None)
    assert Settings(ENVIRONMENT="production", SECRET_KEY="x" * 40, _env_file=None).SECRET_KEY == "x" * 40
