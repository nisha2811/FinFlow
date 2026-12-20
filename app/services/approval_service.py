"""Submission, multi-level approval, info requests, escalation and payment."""
import json
import uuid
from datetime import timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.time import utcnow
from app.models.expense import Expense
from app.models.misc import ExpenseComment
from app.models.user import User
from app.services import policy_service
from app.services.access import Viewer, effective_awaiting
from app.services.audit_service import record_audit
from app.services.notification_service import approvers_for, notify, notify_approvers
from app.services.settings_service import get_settings


def submit_expense(db: Session, expense: Expense, actor: User) -> Expense:
    """Move a draft (or a new claim) into the approval workflow, applying policies."""
    employee = expense.employee or db.get(User, expense.employee_id)
    settings = get_settings(db)
    result = policy_service.evaluate(db, employee, expense.category, expense.amount, expense.expense_date, expense.id)
    expense.policy_flags = json.dumps(result["flags"])
    expense.submitted_at = utcnow()
    threshold = settings["admin_approval_threshold"]
    expense.needs_admin = bool(threshold and expense.amount >= threshold)
    expense.manager_approved_by = expense.manager_approved_at = expense.escalated_at = None
    has_manager = bool(employee.manager_id and employee.manager and employee.manager.is_active)
    expense.awaiting = "MANAGER" if has_manager else "ADMIN"

    if result["blocked"]:
        expense.status, expense.awaiting = "REJECTED", None
        expense.approved_by, expense.approved_at = "Policy Engine", utcnow()
        expense.review_comment = f"Auto-rejected by policy. {result['block_reason']}"
        record_audit(db, "EXPENSE_AUTO_REJECTED", "EXPENSE", expense.id, actor.id, {"comment": expense.review_comment})
        notify(db, employee.id, "Expense auto-rejected", f"'{expense.title}' breaks a spending policy: {result['block_reason']}",
               f"/expense/{expense.id}", "EXPENSE_REJECTED", email="decision")
        return expense

    expense.status = "PENDING"
    record_audit(db, "EXPENSE_SUBMITTED", "EXPENSE", expense.id, actor.id, {"flags": len(result["flags"])})
    flag_note = f" ⚠ {len(result['flags'])} policy flag(s)." if result["flags"] else ""
    notify_approvers(db, employee, expense.awaiting, "New expense awaiting review",
                     f"{employee.name} submitted '{expense.title}' (₹{expense.amount:,.0f}).{flag_note}", f"/expense/{expense.id}", "EXPENSE_SUBMITTED")
    return expense


def _fail(code: int, detail: str):
    raise HTTPException(status_code=code, detail=detail)


def decide(db: Session, expense: Expense, reviewer: User, approve: bool, comment: str | None) -> str:
    """Approve/reject. Returns 'approved', 'forwarded' (awaiting admin) or 'rejected'."""
    viewer = Viewer(db, reviewer)
    viewer.ensure_access(expense)
    if expense.employee_id == reviewer.id:
        _fail(403, "You cannot review your own expense")
    if expense.status != "PENDING":
        _fail(400, "Expense already processed")
    if not viewer.can_review(expense):
        _fail(403, "This expense is awaiting a different approver")
    comment = (comment or "").strip() or None
    if not approve and not comment:
        _fail(422, "Please give a reason when rejecting an expense")

    now = utcnow()
    link = f"/expense/{expense.id}"
    if not approve:
        expense.status, expense.awaiting, expense.approved_by, expense.approved_at, expense.review_comment = "REJECTED", None, reviewer.name, now, comment
        record_audit(db, "EXPENSE_REJECTED", "EXPENSE", expense.id, reviewer.id, {"comment": comment})
        message = f"'{expense.title}' was rejected by {reviewer.name}." + (f" Note: {comment}" if comment else "")
        notify(db, expense.employee_id, "Expense rejected", message, link, "EXPENSE_REJECTED", email="decision")
        return "rejected"

    if reviewer.role == "MANAGER" and expense.needs_admin:
        expense.manager_approved_by, expense.manager_approved_at, expense.awaiting = reviewer.name, now, "ADMIN"
        expense.review_comment = comment
        record_audit(db, "EXPENSE_MANAGER_APPROVED", "EXPENSE", expense.id, reviewer.id, {"comment": comment} if comment else None)
        notify(db, expense.employee_id, "Manager approved your expense",
               f"'{expense.title}' passed manager review and now needs final admin approval.", link, "EXPENSE_FORWARDED", email="decision")
        for admin in db.query(User).filter(User.role == "ADMIN", User.is_active.is_(True)).all():
            notify(db, admin.id, "Final approval needed", f"'{expense.title}' (₹{expense.amount:,.0f}) was approved by {reviewer.name}.", link, "EXPENSE_SUBMITTED", email="approval")
        return "forwarded"

    override = reviewer.role == "ADMIN" and effective_awaiting(expense) == "MANAGER"
    expense.status, expense.awaiting, expense.approved_by, expense.approved_at, expense.review_comment = "APPROVED", None, reviewer.name, now, comment
    record_audit(db, "EXPENSE_APPROVED", "EXPENSE", expense.id, reviewer.id, {"comment": comment, "override": override} if (comment or override) else None)
    message = f"'{expense.title}' was approved by {reviewer.name}." + (f" Note: {comment}" if comment else "")
    notify(db, expense.employee_id, "Expense approved", message, link, "EXPENSE_APPROVED", email="decision")
    return "approved"


def request_info(db: Session, expense: Expense, reviewer: User, question: str) -> None:
    viewer = Viewer(db, reviewer)
    viewer.ensure_access(expense)
    if expense.status != "PENDING" or not viewer.can_review(expense):
        _fail(400 if expense.status != "PENDING" else 403, "You cannot request information on this expense")
    question = question.strip()
    if len(question) < 3:
        _fail(422, "Please describe what information you need")
    expense.status = "NEEDS_INFO"
    db.add(ExpenseComment(id=str(uuid.uuid4()), expense_id=expense.id, user_id=reviewer.id, body=question, kind="INFO_REQUEST"))
    record_audit(db, "EXPENSE_INFO_REQUESTED", "EXPENSE", expense.id, reviewer.id, {"comment": question})
    notify(db, expense.employee_id, "More information needed", f"{reviewer.name} asked about '{expense.title}': {question}",
           f"/expense/{expense.id}", "EXPENSE_INFO", email="decision")


def add_comment(db: Session, expense: Expense, author: User, body: str) -> ExpenseComment:
    Viewer(db, author).ensure_access(expense)
    body = body.strip()
    if not body:
        _fail(422, "Comment cannot be empty")
    comment = ExpenseComment(id=str(uuid.uuid4()), expense_id=expense.id, user_id=author.id, body=body, kind="COMMENT")
    db.add(comment)
    link = f"/expense/{expense.id}"
    employee = expense.employee
    if author.id == expense.employee_id:
        if expense.status == "NEEDS_INFO":
            expense.status = "PENDING"
            record_audit(db, "EXPENSE_INFO_PROVIDED", "EXPENSE", expense.id, author.id)
        for person in approvers_for(db, employee, effective_awaiting(expense) or "MANAGER"):
            notify(db, person.id, "Employee replied", f"{author.name} commented on '{expense.title}': {body[:140]}", link, "EXPENSE_COMMENT", email="comment")
    else:
        notify(db, expense.employee_id, "New comment on your expense", f"{author.name} on '{expense.title}': {body[:140]}", link, "EXPENSE_COMMENT", email="comment")
    return comment


def mark_paid(db: Session, expense: Expense, admin: User, reference: str, paid_on=None) -> None:
    if expense.status != "APPROVED":
        _fail(400, "Only approved expenses can be marked as paid")
    expense.status = "PAID"
    expense.paid_at = paid_on or utcnow()
    expense.paid_by = admin.name
    expense.payment_reference = reference.strip()
    record_audit(db, "EXPENSE_PAID", "EXPENSE", expense.id, admin.id, {"reference": expense.payment_reference})
    notify(db, expense.employee_id, "Reimbursement paid", f"₹{expense.amount:,.0f} for '{expense.title}' was paid (ref {expense.payment_reference}).",
           f"/expense/{expense.id}", "EXPENSE_PAID", email="decision")


def escalate_stale(db: Session) -> int:
    days = get_settings(db)["escalation_days"]
    if not days:
        return 0
    cutoff = utcnow() - timedelta(days=days)
    stale = db.query(Expense).filter(
        Expense.status == "PENDING", Expense.awaiting == "MANAGER", Expense.deleted_at.is_(None),
        Expense.submitted_at.isnot(None), Expense.submitted_at < cutoff,
    ).all()
    for expense in stale:
        expense.awaiting, expense.escalated_at = "ADMIN", utcnow()
        record_audit(db, "EXPENSE_ESCALATED", "EXPENSE", expense.id, None, {"after_days": days})
        message = f"'{expense.title}' has waited over {days} day(s) for manager review and was escalated."
        for admin in db.query(User).filter(User.role == "ADMIN", User.is_active.is_(True)).all():
            notify(db, admin.id, "Expense escalated", message, f"/expense/{expense.id}", "EXPENSE_ESCALATED", email="approval")
        if expense.employee and expense.employee.manager_id:
            notify(db, expense.employee.manager_id, "Review overdue - escalated to admin", message, f"/expense/{expense.id}", "EXPENSE_ESCALATED", email="approval")
    db.commit()
    return len(stale)
