from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_role
from app.db.database import get_db
from app.models.expense import Expense
from app.models.user import User
from app.services.expense_service import analytics, scoped_query, serialize_expense

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/overview")
def overview(
    months: int = Query(6, ge=1, le=24),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Role-scoped analytics: status split, categories, monthly trend, top spenders."""
    return analytics(db, current_user, months)


@router.post("/send-now")
def email_me_report(
    months: int = Query(1, ge=1, le=12),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Queue an Excel report of the last N months to the signed-in user."""
    from datetime import datetime, timedelta

    from fastapi import HTTPException

    from app.core.config import settings
    from app.core.time import utcnow
    from app.services.jobs import send_report_to

    if not settings.mail_enabled:
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this server")
    end = utcnow() + timedelta(days=1)
    start = datetime.combine((utcnow().replace(day=1) - timedelta(days=31 * (months - 1))).replace(day=1).date(), datetime.min.time())
    send_report_to(db, current_user, start, end, f"last {months} month(s)", force=True)
    db.commit()
    return {"message": "Report queued - it will arrive in your inbox shortly"}


@router.get("/summary")
def report(current_user: User = Depends(require_role(["ADMIN", "MANAGER"])), db: Session = Depends(get_db)):
    total = scoped_query(db, current_user).with_entities(func.sum(Expense.amount)).scalar()
    return {"total_amount": total or 0}


@router.get("/employee_summary")
def employee_report(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    expenses = db.query(Expense).filter(Expense.employee_id == current_user.id).all()
    return {
        "employee_name": current_user.name,
        "expense_count": len(expenses),
        "total_amount": round(sum(e.amount or 0 for e in expenses), 2),
        "expenses": [serialize_expense(e) for e in expenses],
    }


@router.get("/category-wise")
def category_wise_report(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        scoped_query(db, current_user)
        .with_entities(Expense.category, func.sum(Expense.amount).label("amount"), func.count(Expense.id).label("count"))
        .group_by(Expense.category)
        .all()
    )
    return [{"category": r.category, "amount": r.amount, "count": r.count} for r in rows]


@router.get("/employee-wise")
def employee_wise_report(
    current_user: User = Depends(require_role(["ADMIN", "MANAGER"])), db: Session = Depends(get_db)
):
    rows = (
        scoped_query(db, current_user)
        .with_entities(User.name.label("employee"), func.count(Expense.id).label("count"), func.sum(Expense.amount).label("amount"))
        .group_by(User.id, User.name)
        .order_by(func.sum(Expense.amount).desc())
        .all()
    )
    return [{"employee": r.employee, "count": r.count, "amount": r.amount or 0} for r in rows]
