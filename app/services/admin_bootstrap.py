"""Bootstrap and maintain the single FinFlow administrator account.

The administrator is never exposed through public registration. It is created
from ``ADMIN_NAME`` / ``ADMIN_EMAIL`` / ``ADMIN_PASSWORD`` in the environment.

Unlike the previous implementation, an *existing* administrator is also kept
in sync with those values on start-up. Previously the account was only created
when no administrator existed, so a database that already held an administrator
(for example seeded with an old password) could never be logged into with the
credentials in ``.env``.
"""
import logging
import re
import uuid

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.models.user import User

logger = logging.getLogger("expense_management")


def password_issues(password: str) -> list[str]:
    issues = []
    if len(password) < 8:
        issues.append("at least 8 characters")
    if not re.search(r"[A-Z]", password):
        issues.append("an uppercase letter")
    if not re.search(r"[a-z]", password):
        issues.append("a lowercase letter")
    if not re.search(r"\d", password):
        issues.append("a number")
    if not re.search(r"[^A-Za-z0-9]", password):
        issues.append("a special character")
    return issues


def validate_admin_settings() -> None:
    """Fail fast on unsafe administrator configuration in production."""
    if not settings.AUTO_SEED_ADMIN:
        return
    problems = []
    if not settings.ADMIN_EMAIL.strip():
        problems.append("ADMIN_EMAIL is not set")
    if not settings.ADMIN_PASSWORD:
        problems.append("ADMIN_PASSWORD is not set")
    else:
        weak = password_issues(settings.ADMIN_PASSWORD)
        if weak:
            problems.append("ADMIN_PASSWORD is weak (needs " + ", ".join(weak) + ")")
    if not problems:
        return
    message = "Administrator configuration: " + "; ".join(problems)
    if settings.is_production_like:
        raise RuntimeError(message)
    logger.warning("%s. Update .env to harden the administrator account.", message)


def _pick_primary(admins: list[User], configured_email: str) -> User:
    def rank(user: User):
        return (
            (user.email or "").lower() != configured_email,
            not user.is_active,
            str(user.created_at or ""),
            user.id,
        )

    return sorted(admins, key=rank)[0]


def ensure_single_admin(db: Session) -> User | None:
    configured_email = settings.ADMIN_EMAIL.strip().lower()
    configured_password = settings.ADMIN_PASSWORD
    configured_name = settings.ADMIN_NAME.strip() or "FinFlow Administrator"

    admins = db.query(User).filter(User.role == "ADMIN").all()
    primary = _pick_primary(admins, configured_email) if admins else None

    # Repair legacy databases that contain more than one administrator.
    for duplicate in admins:
        if primary is not None and duplicate.id != primary.id:
            duplicate.is_active = False
            duplicate.role = "EMPLOYEE"
            logger.warning("Demoted duplicate administrator %s", duplicate.email)

    credentials_available = bool(configured_email and configured_password)

    if primary is None:
        if not credentials_available:
            logger.error(
                "No administrator exists and ADMIN_EMAIL / ADMIN_PASSWORD are not set in .env - "
                "nobody can sign in as administrator."
            )
            db.commit()
            return None
        holder = db.query(User).filter(func.lower(User.email) == configured_email).first()
        if holder is not None:
            logger.error(
                "ADMIN_EMAIL %s already belongs to a non-administrator account; refusing to promote it. "
                "Choose a different ADMIN_EMAIL.",
                configured_email,
            )
            db.commit()
            return None
        primary = User(
            id=str(uuid.uuid4()),
            name=configured_name,
            email=configured_email,
            password_hash=hash_password(configured_password),
            role="ADMIN",
            is_active=True,
        )
        db.add(primary)
        db.commit()
        db.refresh(primary)
        logger.info("Administrator account created: %s", primary.email)
        return primary

    changed = []
    if not primary.is_active:
        primary.is_active = True
        changed.append("reactivated")
    if primary.failed_login_attempts or primary.locked_until:
        primary.failed_login_attempts = 0
        primary.locked_until = None
        changed.append("lockout cleared")

    if settings.ADMIN_SYNC_ON_STARTUP and credentials_available:
        if (primary.email or "").lower() != configured_email:
            holder = db.query(User).filter(func.lower(User.email) == configured_email, User.id != primary.id).first()
            if holder is None:
                primary.email = configured_email
                changed.append("email")
            else:
                logger.error("ADMIN_EMAIL %s is used by another account; email left unchanged.", configured_email)
        if primary.name != configured_name:
            primary.name = configured_name
            changed.append("name")
        if not verify_password(configured_password, primary.password_hash):
            primary.password_hash = hash_password(configured_password)
            changed.append("password")

    db.commit()
    if changed:
        logger.info("Administrator %s synchronised with .env (%s)", primary.email, ", ".join(changed))
    return primary
