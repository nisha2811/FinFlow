"""Create or re-sync the single FinFlow administrator from the command line.

    python scripts/create_admin.py --from-env              # uses ADMIN_* from .env
    python scripts/create_admin.py --name "Jane" --email jane@corp.com   # prompts for password

The application also does this automatically on start-up (AUTO_SEED_ADMIN).
No password is ever accepted as a command-line argument or stored in the repo.
"""
import argparse
import getpass
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.database import Base, SessionLocal, engine  # noqa: E402
from app.models.user import User  # noqa: E402
from app.services.admin_bootstrap import ensure_single_admin, password_issues  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or re-sync the FinFlow administrator")
    parser.add_argument("--from-env", action="store_true", help="use ADMIN_NAME/EMAIL/PASSWORD from .env")
    parser.add_argument("--name")
    parser.add_argument("--email")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if args.from_env:
            admin = ensure_single_admin(db)
            if not admin:
                raise SystemExit("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first.")
            print(f"Administrator ready: {admin.email}")
            return

        if not args.name or not args.email:
            parser.error("--name and --email are required (or use --from-env)")
        password = getpass.getpass("Admin password: ")
        if password != getpass.getpass("Confirm admin password: "):
            raise SystemExit("Passwords do not match")
        issues = password_issues(password)
        if issues:
            raise SystemExit("Password needs: " + ", ".join(issues))

        email = args.email.strip().lower()
        existing = db.query(User).filter(User.role == "ADMIN").first()
        if existing:
            existing.name, existing.email, existing.password_hash = args.name.strip(), email, hash_password(password)
            existing.is_active, existing.failed_login_attempts, existing.locked_until = True, 0, None
            db.commit()
            print(f"Administrator updated: {existing.email}")
            return
        if db.query(User).filter(User.email == email).first():
            raise SystemExit("A user with this email already exists")
        db.add(User(id=str(uuid.uuid4()), name=args.name.strip(), email=email,
                    password_hash=hash_password(password), role="ADMIN", is_active=True))
        db.commit()
        print(f"Administrator created: {email}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
