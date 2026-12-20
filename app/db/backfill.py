"""Idempotent data fix-ups for rows created before the 2.1 feature set."""
import logging

from sqlalchemy import text
from sqlalchemy.orm import Session

logger = logging.getLogger("expense_management")


def backfill(db: Session) -> None:
    statements = [
        "UPDATE expenses SET currency = 'INR' WHERE currency IS NULL",
        "UPDATE expenses SET original_amount = amount WHERE original_amount IS NULL",
        "UPDATE expenses SET exchange_rate = 1 WHERE exchange_rate IS NULL",
        "UPDATE expenses SET submitted_at = created_at WHERE submitted_at IS NULL AND status <> 'DRAFT'",
        "UPDATE expenses SET awaiting = 'MANAGER' WHERE status = 'PENDING' AND awaiting IS NULL "
        "AND employee_id IN (SELECT id FROM users WHERE manager_id IS NOT NULL)",
        "UPDATE expenses SET awaiting = 'ADMIN' WHERE status = 'PENDING' AND awaiting IS NULL",
    ]
    try:
        for statement in statements:
            db.execute(text(statement))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()
        logger.exception("Data backfill failed")
