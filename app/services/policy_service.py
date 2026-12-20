"""Spending policies (per-claim limits) and monthly budgets."""
from calendar import monthrange
from datetime import date, datetime, timedelta

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from app.core.constants import COMMITTED
from app.core.time import utcnow
from app.models.expense import Expense
from app.models.misc import Budget, Policy
from app.models.user import User
from app.services.access import Viewer
from app.services.settings_service import get_settings


def month_bounds(day: date) -> tuple[date, date]:
    return day.replace(day=1), day.replace(day=monthrange(day.year, day.month)[1])


def _in_month(start: date, end: date):
    return or_(
        and_(Expense.expense_date >= start, Expense.expense_date <= end),
        and_(
            Expense.expense_date.is_(None),
            Expense.created_at >= datetime.combine(start, datetime.min.time()),
            Expense.created_at < datetime.combine(end + timedelta(days=1), datetime.min.time()),
        ),
    )


def budget_spent(db: Session, budget: Budget, day: date, exclude_expense_id: str | None = None) -> float:
    start, end = month_bounds(day)
    query = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
        Expense.deleted_at.is_(None), Expense.status.in_(COMMITTED), _in_month(start, end)
    )
    if exclude_expense_id:
        query = query.filter(Expense.id != exclude_expense_id)
    if budget.scope_type == "EMPLOYEE":
        query = query.filter(Expense.employee_id == budget.scope_id)
    elif budget.scope_type == "TEAM":
        query = query.filter(Expense.employee_id.in_(db.query(User.id).filter(User.manager_id == budget.scope_id)))
    if budget.category:
        query = query.filter(Expense.category == budget.category)
    return round(float(query.scalar() or 0), 2)


def scope_label(db: Session, budget: Budget) -> str:
    if budget.scope_type == "ORG":
        return "Company-wide"
    if budget.scope_type == "CATEGORY":
        return budget.category or "Category"
    user = db.get(User, budget.scope_id) if budget.scope_id else None
    name = user.name if user else "Unknown"
    return f"Team of {name}" if budget.scope_type == "TEAM" else name


def usage_payload(db: Session, budget: Budget, day: date | None = None) -> dict:
    day = day or utcnow().date()
    warn = get_settings(db)["budget_warning_percent"]
    spent = budget_spent(db, budget, day)
    percent = round(spent / budget.amount * 100, 1) if budget.amount else 0
    start, end = month_bounds(day)
    return {
        "id": budget.id,
        "name": budget.name,
        "scope_type": budget.scope_type,
        "scope_id": budget.scope_id,
        "scope_label": scope_label(db, budget),
        "category": budget.category,
        "amount": budget.amount,
        "is_active": budget.is_active,
        "spent": spent,
        "remaining": round(budget.amount - spent, 2),
        "percent": percent,
        "state": "over" if percent >= 100 else "warning" if percent >= warn else "ok",
        "month": start.strftime("%Y-%m"),
        "days_in_month": end.day,
    }


def visible_budgets(db: Session, user: User, viewer: Viewer | None = None) -> list[Budget]:
    query = db.query(Budget).filter(Budget.is_active.is_(True)) if user.role != "ADMIN" else db.query(Budget)
    budgets = query.order_by(Budget.created_at).all()
    if user.role == "ADMIN":
        return budgets
    viewer = viewer or Viewer(db, user)
    if user.role == "EMPLOYEE":
        return [
            b for b in budgets
            if (b.scope_type == "EMPLOYEE" and b.scope_id == user.id)
            or (b.scope_type == "TEAM" and b.scope_id and b.scope_id == user.manager_id)
        ]
    team_ids = {
        uid for (uid,) in db.query(User.id).filter(User.manager_id.in_(viewer.covered_manager_ids)).all()
    }
    return [
        b for b in budgets
        if b.scope_type in ("ORG", "CATEGORY")
        or (b.scope_type == "TEAM" and b.scope_id in viewer.covered_manager_ids)
        or (b.scope_type == "EMPLOYEE" and b.scope_id in team_ids)
    ]


def _applicable(budget: Budget, employee: User, category: str) -> bool:
    if not budget.is_active:
        return False
    if budget.category and budget.category != category:
        return False
    if budget.scope_type == "EMPLOYEE":
        return budget.scope_id == employee.id
    if budget.scope_type == "TEAM":
        return bool(employee.manager_id) and budget.scope_id == employee.manager_id
    return True  # ORG, CATEGORY (category already matched)


def evaluate(db: Session, employee: User, category: str, amount_inr: float, expense_date: date | None = None, exclude_expense_id: str | None = None) -> dict:
    """Return policy/budget findings for a prospective claim."""
    flags: list[dict] = []
    for policy in db.query(Policy).filter(Policy.is_active.is_(True)).all():
        if policy.category and policy.category != category:
            continue
        if amount_inr > policy.max_amount:
            scope = f" for {policy.category}" if policy.category else ""
            flags.append({
                "code": "POLICY_LIMIT",
                "severity": "block" if policy.action == "REJECT" else "warning",
                "message": f"{policy.name}: ₹{amount_inr:,.0f} exceeds the ₹{policy.max_amount:,.0f} limit{scope}",
                "policy_id": policy.id,
            })

    impacts = []
    day = expense_date or utcnow().date()
    for budget in db.query(Budget).filter(Budget.is_active.is_(True)).all():
        if not _applicable(budget, employee, category):
            continue
        spent = budget_spent(db, budget, day, exclude_expense_id)
        after = round(spent + amount_inr, 2)
        impacts.append({
            "budget_id": budget.id,
            "label": budget.name or scope_label(db, budget),
            "amount": budget.amount,
            "spent": spent,
            "after": after,
            "remaining_after": round(budget.amount - after, 2),
            "exceeds": after > budget.amount,
        })
        if after > budget.amount:
            flags.append({
                "code": "BUDGET_EXCEEDED",
                "severity": "warning",
                "message": f"Pushes '{budget.name or scope_label(db, budget)}' budget over by ₹{after - budget.amount:,.0f}",
                "budget_id": budget.id,
            })
    blocked = [f for f in flags if f["severity"] == "block"]
    return {"flags": flags, "impacts": impacts, "blocked": bool(blocked), "block_reason": blocked[0]["message"] if blocked else None}
