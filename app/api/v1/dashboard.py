from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_role
from app.db.database import get_db
from app.services.access import Viewer
from app.models.expense import Expense
from app.models.user import User
from app.services.expense_service import analytics
from app.services.policy_service import usage_payload, visible_budgets

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _budgets(db: Session, user: User) -> list[dict]:
    items = [usage_payload(db, b) for b in visible_budgets(db, user) if b.is_active]
    return sorted(items, key=lambda b: -b["percent"])[:4]


def _flat(data: dict) -> dict:
    """Flat headline numbers (kept for API compatibility) plus rich analytics."""
    summary = data["summary"]
    by, amt = summary["by_status"], summary["amount_by_status"]
    return {
        "needs_info": by["NEEDS_INFO"],
        "paid": by["PAID"],
        "drafts": data["drafts"],
        "paid_amount": amt["PAID"],
        "comparison": data["comparison"],
        "departments": data["departments"],
        "total_expenses": summary["count"] - by["DRAFT"],
        "approved": by["APPROVED"],
        "rejected": by["REJECTED"],
        "pending": by["PENDING"],
        "pending_approvals": by["PENDING"],
        "total_amount": summary["total_amount"],
        "pending_amount": round(amt["PENDING"] + amt["NEEDS_INFO"], 2),
        "approved_amount": amt["APPROVED"],
        "highest_expense": data["highest_expense"],
        "most_used_category": data["most_used_category"],
        "approval_rate": data["approval_rate"],
        "categories": data["categories"],
        "monthly": data["monthly"],
        "top_spenders": data["top_spenders"],
        "recent": data["recent"],
    }


@router.get("")
def dashboard(current_user: User = Depends(require_role(["ADMIN"])), db: Session = Depends(get_db)):
    result = _flat(analytics(db, current_user))
    result["budgets"] = _budgets(db, current_user)
    result["awaiting_admin"] = db.query(Expense).filter(Expense.status == "PENDING", Expense.deleted_at.is_(None), Expense.awaiting == "ADMIN").count()
    counts = dict(
        db.query(User.role, func.count(User.id)).filter(User.is_active.is_(True)).group_by(User.role).all()
    )
    unassigned = (
        db.query(User)
        .filter(User.role == "EMPLOYEE", User.is_active.is_(True), User.manager_id.is_(None))
        .count()
    )
    result.update(
        {
            "employees": counts.get("EMPLOYEE", 0),
            "managers": counts.get("MANAGER", 0),
            "active_employees": counts.get("EMPLOYEE", 0),
            "unassigned_employees": unassigned,
        }
    )
    return result


@router.get("/manager_dashboard")
def manager_dashboard(current_user: User = Depends(require_role(["MANAGER"])), db: Session = Depends(get_db)):
    result = _flat(analytics(db, current_user))
    result["budgets"] = _budgets(db, current_user)
    result.update(
        {
            "manager_name": current_user.name,
            "team_size": db.query(User)
            .filter(User.role == "EMPLOYEE", User.manager_id.in_(Viewer(db, current_user).covered_manager_ids), User.is_active.is_(True))
            .count(),
        }
    )
    return result


@router.get("/employee_dashboard")
def employee_dashboard(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    result = _flat(analytics(db, current_user))
    result["budgets"] = _budgets(db, current_user)
    result["employee_name"] = current_user.name
    return result
