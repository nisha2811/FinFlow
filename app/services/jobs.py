"""Background maintenance: outbox delivery, escalation, digests, monthly reports, retention."""
import asyncio
import logging
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy.orm import Session

from app.core import email as mail
from app.core.config import settings
from app.core.files import build_xlsx
from app.core.time import utcnow
from app.db.database import SessionLocal
from app.models.audit_log import AuditLog
from app.models.expense import Expense
from app.models.misc import ExpenseComment
from app.models.user import User
from app.services.access import Viewer
from app.services.approval_service import escalate_stale
from app.services.audit_service import record_audit
from app.services.expense_service import analytics, apply_filters, scoped_query
from app.services.export_rows import EXPORT_HEADERS, expense_rows
from app.services.settings_service import get_marker, get_settings, set_marker

logger = logging.getLogger("expense_management")


def purge_trash(db: Session) -> int:
    days = get_settings(db)["retention_days"]
    old = db.query(Expense).filter(Expense.deleted_at.isnot(None), Expense.deleted_at < utcnow() - timedelta(days=days)).all()
    for expense in old:
        purge_expense(db, expense, None)
    db.commit()
    return len(old)


def purge_expense(db: Session, expense: Expense, actor_id: str | None) -> None:
    if expense.receipt_path:
        base = Path(settings.UPLOAD_DIR).resolve()
        path = Path(expense.receipt_path).resolve()
        if base in path.parents:
            path.unlink(missing_ok=True)
    db.query(ExpenseComment).filter(ExpenseComment.expense_id == expense.id).delete()
    record_audit(db, "EXPENSE_PURGED", "EXPENSE", expense.id, actor_id, {"title": expense.title})
    db.delete(expense)


def purge_audit(db: Session) -> int:
    days = get_settings(db)["audit_retention_days"]
    if not days:
        return 0
    removed = db.query(AuditLog).filter(AuditLog.created_at < utcnow() - timedelta(days=days)).delete()
    db.commit()
    return removed


def send_digests(db: Session) -> int:
    now = utcnow()
    today = now.date().isoformat()
    if now.hour < get_settings(db)["digest_hour_utc"] or get_marker(db, "digest") == today:
        return 0
    set_marker(db, "digest", today)
    sent = 0
    for user in db.query(User).filter(User.role.in_(["MANAGER", "ADMIN"]), User.is_active.is_(True), User.email_digest.is_(True)).all():
        viewer = Viewer(db, user)
        pending = [e for e in scoped_query(db, user, viewer).filter(Expense.status == "PENDING").all() if viewer.can_review(e)]
        if not pending:
            continue
        total = sum(e.amount for e in pending)
        oldest = min((e.submitted_at or e.created_at or now) for e in pending)
        rows = [(e.title[:40], f"₹{e.amount:,.0f}") for e in pending[:8]]
        if mail.enqueue(db, user, "digest", f"FinFlow: {len(pending)} expense(s) awaiting your review", "Your daily approvals digest",
                        [f"You have <strong>{len(pending)}</strong> expense(s) worth <strong>₹{total:,.0f}</strong> waiting.",
                         f"The oldest has been waiting since {oldest:%d %b %Y}."], "/approvals", "Review now", rows=rows):
            sent += 1
    db.commit()
    return sent


def period_report(db: Session, user: User, start: datetime, end: datetime):
    query = apply_filters(scoped_query(db, user, include_drafts=False))
    query = query.filter(Expense.created_at >= start, Expense.created_at < end)
    rows = list(expense_rows(query))
    return rows, build_xlsx([("Expenses", EXPORT_HEADERS, rows)])


def send_report_to(db: Session, user: User, start: datetime, end: datetime, label: str, force: bool = False) -> bool:
    rows, data = period_report(db, user, start, end)
    total = sum(r[2] for r in rows)
    return mail.enqueue(
        db, user, "monthly", f"FinFlow report - {label}", f"Your {label} expense report",
        [f"<strong>{len(rows)}</strong> expense(s) totalling <strong>₹{total:,.0f}</strong>. The full list is attached as an Excel file."],
        "/reports", "Open analytics", attachment=(f"finflow-{label.replace(' ', '-')}.xlsx", data), force=force,
    )


def send_monthly_reports(db: Session) -> int:
    now = utcnow()
    key = now.strftime("%Y-%m")
    if now.day != 1 or get_marker(db, "monthly") == key:
        return 0
    set_marker(db, "monthly", key)
    end = datetime(now.year, now.month, 1)
    start = (end - timedelta(days=1)).replace(day=1)
    sent = 0
    for user in db.query(User).filter(User.is_active.is_(True), User.email_monthly_report.is_(True)).all():
        sent += send_report_to(db, user, start, end, start.strftime("%B %Y"))
    db.commit()
    return sent


def maintenance(db: Session) -> dict:
    result = {
        "escalated": escalate_stale(db), "purged": purge_trash(db), "audit_purged": purge_audit(db),
        "digests": send_digests(db), "reports": send_monthly_reports(db),
    }
    db.commit()
    return result


async def job_loop(poll_seconds: int = 20) -> None:
    tick = 0
    while True:
        db = SessionLocal()
        try:
            await mail.process_outbox(db)
            if tick % 45 == 0:
                logger.info("Maintenance: %s", maintenance(db))
        except Exception:  # noqa: BLE001
            logger.exception("Background job failed")
        finally:
            db.close()
        tick += 1
        await asyncio.sleep(poll_seconds)
