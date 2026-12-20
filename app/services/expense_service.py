import json
from collections import defaultdict
from datetime import date, datetime, timedelta

from sqlalchemy import func, or_
from sqlalchemy.orm import Query, Session

from app.core.constants import COMMITTED, STATUSES
from app.core.time import utcnow
from app.models.expense import Expense
from app.models.user import User
from app.services.access import Viewer, effective_awaiting

SORT_FIELDS = {
    "created_at": Expense.created_at,
    "amount": Expense.amount,
    "title": Expense.title,
    "status": Expense.status,
    "category": Expense.category,
    "expense_date": Expense.expense_date,
}


def scoped_query(db: Session, user: User, viewer: Viewer | None = None, include_deleted: bool = False, include_drafts: bool = True) -> Query:
    """Expenses visible to ``user`` (joined with the employee)."""
    query = db.query(Expense).outerjoin(User, Expense.employee_id == User.id)
    if not include_deleted:
        query = query.filter(Expense.deleted_at.is_(None))
    if user.role == "EMPLOYEE":
        query = query.filter(Expense.employee_id == user.id)
        if not include_drafts:
            query = query.filter(Expense.status != "DRAFT")
        return query
    query = query.filter(Expense.status != "DRAFT")
    if user.role == "MANAGER":
        viewer = viewer or Viewer(db, user)
        query = query.filter(User.manager_id.in_(viewer.covered_manager_ids))
    return query


def apply_filters(query: Query, *, q=None, status=None, category=None, employee_id=None, department=None,
                  date_from: date | None = None, date_to: date | None = None, min_amount=None, max_amount=None) -> Query:
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.filter(or_(
            func.lower(Expense.title).like(like), func.lower(Expense.category).like(like),
            func.lower(Expense.description).like(like), func.lower(User.name).like(like), func.lower(User.email).like(like),
        ))
    if status:
        query = query.filter(Expense.status == status.upper())
    if category:
        query = query.filter(Expense.category == category)
    if employee_id:
        query = query.filter(Expense.employee_id == employee_id)
    if department:
        query = query.filter(User.department == department)
    if date_from:
        query = query.filter(Expense.created_at >= datetime.combine(date_from, datetime.min.time()))
    if date_to:
        query = query.filter(Expense.created_at < datetime.combine(date_to + timedelta(days=1), datetime.min.time()))
    if min_amount is not None:
        query = query.filter(Expense.amount >= min_amount)
    if max_amount is not None:
        query = query.filter(Expense.amount <= max_amount)
    return query


def apply_sort(query: Query, sort_by: str, order: str) -> Query:
    column = SORT_FIELDS.get(sort_by, Expense.created_at)
    return query.order_by((column.asc() if order == "asc" else column.desc()).nulls_last(), Expense.id)


def parse_flags(expense: Expense) -> list[dict]:
    try:
        return json.loads(expense.policy_flags) if expense.policy_flags else []
    except ValueError:
        return []


def serialize_expense(expense: Expense, viewer: Viewer | None = None) -> dict:
    employee = expense.employee
    data = {
        "id": expense.id, "title": expense.title, "amount": expense.amount, "category": expense.category,
        "description": expense.description, "status": expense.status,
        "currency": expense.currency or "INR",
        "original_amount": expense.original_amount if expense.original_amount is not None else expense.amount,
        "exchange_rate": expense.exchange_rate or 1.0,
        "receipt_path": expense.receipt_path, "has_receipt": bool(expense.receipt_path), "receipt_filename": expense.receipt_filename,
        "employee_id": expense.employee_id, "employee_name": employee.name if employee else None,
        "employee_email": employee.email if employee else None, "department": employee.department if employee else None,
        "approved_by": expense.approved_by, "approved_at": expense.approved_at, "review_comment": expense.review_comment,
        "awaiting": effective_awaiting(expense), "needs_admin": bool(expense.needs_admin),
        "manager_approved_by": expense.manager_approved_by, "manager_approved_at": expense.manager_approved_at,
        "escalated_at": expense.escalated_at, "submitted_at": expense.submitted_at,
        "flags": parse_flags(expense),
        "paid_at": expense.paid_at, "paid_by": expense.paid_by, "payment_reference": expense.payment_reference,
        "report_id": expense.report_id, "report_title": expense.report.title if expense.report else None,
        "deleted_at": expense.deleted_at,
        "expense_date": expense.expense_date, "created_at": expense.created_at, "updated_at": expense.updated_at,
    }
    if viewer:
        data.update(can_review=viewer.can_review(expense), can_edit=viewer.can_edit(expense), can_pay=viewer.can_pay(expense))
    return data


def summarize(query: Query) -> dict:
    rows = query.with_entities(Expense.status, func.count(Expense.id), func.coalesce(func.sum(Expense.amount), 0)).group_by(Expense.status).all()
    by_status = {s: 0 for s in STATUSES}
    amount_by_status = {s: 0.0 for s in STATUSES}
    for status, count, amount in rows:
        by_status[status or "PENDING"] = count
        amount_by_status[status or "PENDING"] = round(float(amount), 2)
    return {
        "count": sum(by_status.values()),
        "total_amount": round(sum(v for s, v in amount_by_status.items() if s != "DRAFT"), 2),
        "by_status": by_status,
        "amount_by_status": amount_by_status,
    }


def _month_buckets(months: int) -> list[str]:
    today = utcnow().date().replace(day=1)
    keys, year, month = [], today.year, today.month
    for _ in range(months):
        keys.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            month, year = 12, year - 1
    return list(reversed(keys))


def _period_total(base: Query, start: datetime, end: datetime) -> dict:
    amount, count = base.filter(Expense.status.in_(COMMITTED), Expense.created_at >= start, Expense.created_at < end).with_entities(
        func.coalesce(func.sum(Expense.amount), 0), func.count(Expense.id)
    ).one()
    return {"amount": round(float(amount), 2), "count": count}


def _pct(current: float, previous: float):
    return round((current - previous) / previous * 100, 1) if previous else None


def comparison(base: Query) -> dict:
    today = utcnow().date()
    first = datetime.combine(today.replace(day=1), datetime.min.time())
    nxt = datetime.combine((today.replace(day=28) + timedelta(days=4)).replace(day=1), datetime.min.time())
    prev_first = datetime.combine((first - timedelta(days=1)).replace(day=1), datetime.min.time())
    ly_first = first.replace(year=first.year - 1)
    ly_next = nxt.replace(year=nxt.year - 1)
    current = _period_total(base, first, nxt)
    previous = _period_total(base, prev_first, first)
    last_year = _period_total(base, ly_first, ly_next)
    return {
        "current_month": current, "previous_month": previous, "same_month_last_year": last_year,
        "mom_pct": _pct(current["amount"], previous["amount"]), "yoy_pct": _pct(current["amount"], last_year["amount"]),
    }


def analytics(db: Session, user: User, months: int = 6) -> dict:
    """Role-scoped analytics shared by dashboards and the reports page (drafts excluded)."""
    viewer = Viewer(db, user)
    base = scoped_query(db, user, viewer, include_drafts=False)
    summary = summarize(base)
    highest = base.with_entities(func.coalesce(func.max(Expense.amount), 0)).scalar() or 0

    categories = [
        {"category": r.category or "Uncategorised", "amount": round(float(r.amount or 0), 2), "count": r.count}
        for r in base.with_entities(Expense.category, func.sum(Expense.amount).label("amount"), func.count(Expense.id).label("count"))
        .group_by(Expense.category).order_by(func.sum(Expense.amount).desc()).all()
    ]

    keys = _month_buckets(months)
    start = datetime.strptime(keys[0] + "-01", "%Y-%m-%d")
    totals: dict[str, dict] = defaultdict(lambda: {"amount": 0.0, "count": 0, "approved": 0.0})
    for created_at, amount, status in base.filter(Expense.created_at >= start).with_entities(Expense.created_at, Expense.amount, Expense.status):
        bucket = totals[created_at.strftime("%Y-%m")]
        bucket["amount"] += amount or 0
        bucket["count"] += 1
        if status in ("APPROVED", "PAID"):
            bucket["approved"] += amount or 0
    monthly = [
        {"month": k, "label": datetime.strptime(k, "%Y-%m").strftime("%b %y"), "amount": round(totals[k]["amount"], 2),
         "approved": round(totals[k]["approved"], 2), "count": totals[k]["count"]}
        for k in keys
    ]

    top_spenders, departments = [], []
    if user.role in ("ADMIN", "MANAGER"):
        top_spenders = [
            {"employee": r.name, "amount": round(float(r.amount or 0), 2), "count": r.count}
            for r in base.with_entities(User.name.label("name"), func.sum(Expense.amount).label("amount"), func.count(Expense.id).label("count"))
            .group_by(User.id, User.name).order_by(func.sum(Expense.amount).desc()).limit(5).all()
        ]
        departments = [
            {"department": r.department or "Unassigned", "amount": round(float(r.amount or 0), 2), "count": r.count}
            for r in base.with_entities(User.department.label("department"), func.sum(Expense.amount).label("amount"), func.count(Expense.id).label("count"))
            .group_by(User.department).order_by(func.sum(Expense.amount).desc()).all()
        ]

    recent = [serialize_expense(e, viewer) for e in apply_sort(base, "created_at", "desc").limit(6).all()]
    done = summary["by_status"]["APPROVED"] + summary["by_status"]["PAID"]
    decided = done + summary["by_status"]["REJECTED"]
    drafts = scoped_query(db, user, viewer).filter(Expense.status == "DRAFT").count() if user.role == "EMPLOYEE" else 0

    return {
        "summary": summary, "highest_expense": round(float(highest), 2),
        "most_used_category": categories[0]["category"] if categories else "N/A",
        "approval_rate": round(done / decided * 100, 1) if decided else None,
        "categories": categories, "monthly": monthly, "top_spenders": top_spenders, "departments": departments,
        "comparison": comparison(base), "recent": recent, "drafts": drafts,
    }
