from collections import defaultdict
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session, contains_eager

from app.core.dependencies import require_admin
from app.core.files import csv_response, xlsx_multi_response
from app.core.time import utcnow
from app.db.database import get_db
from app.models.expense import Expense
from app.models.user import User
from app.services import approval_service
from app.services.expense_service import scoped_query

router = APIRouter(prefix="/payments", tags=["Payments"])


class MarkPaid(BaseModel):
    expense_ids: list[str] = Field(min_length=1, max_length=100)
    reference: str = Field(min_length=2, max_length=80)
    paid_on: date | None = None


@router.get("/summary")
def summary(current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    base = scoped_query(db, current_user)
    unpaid_amount, unpaid_count = base.filter(Expense.status == "APPROVED").with_entities(func.coalesce(func.sum(Expense.amount), 0), func.count(Expense.id)).one()
    month_start = datetime.combine(utcnow().date().replace(day=1), datetime.min.time())
    paid_amount, paid_count = base.filter(Expense.status == "PAID", Expense.paid_at >= month_start).with_entities(func.coalesce(func.sum(Expense.amount), 0), func.count(Expense.id)).one()
    return {"unpaid_amount": round(float(unpaid_amount), 2), "unpaid_count": unpaid_count,
            "paid_this_month_amount": round(float(paid_amount), 2), "paid_this_month_count": paid_count}


@router.post("/mark-paid")
def mark_paid(request: MarkPaid, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    paid_on = datetime.combine(request.paid_on, datetime.min.time()) if request.paid_on else None
    done, failed = [], []
    for expense_id in dict.fromkeys(request.expense_ids):
        expense = db.query(Expense).filter(Expense.id == expense_id, Expense.deleted_at.is_(None)).first()
        if not expense:
            failed.append({"id": expense_id, "reason": "Expense not found"})
            continue
        try:
            approval_service.mark_paid(db, expense, current_user, request.reference, paid_on)
            done.append(expense_id)
        except HTTPException as exc:
            failed.append({"id": expense_id, "reason": exc.detail})
    db.commit()
    return {"message": f"{len(done)} expense(s) marked as paid", "succeeded": done, "failed": failed}


@router.get("/payroll/export")
def payroll_export(format: str = Query("excel", pattern="^(excel|csv)$"), current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Approved, unpaid claims grouped per employee - ready for a payroll/bank batch."""
    rows = (scoped_query(db, current_user).filter(Expense.status == "APPROVED").options(contains_eager(Expense.employee))
            .order_by(User.name, Expense.created_at).all())
    grouped = defaultdict(lambda: {"email": "", "dept": "", "count": 0, "total": 0.0})
    detail = []
    for e in rows:
        g = grouped[e.employee.name]
        g["email"], g["dept"] = e.employee.email, e.employee.department or ""
        g["count"] += 1
        g["total"] = round(g["total"] + e.amount, 2)
        detail.append([e.employee.name, e.employee.email, e.title, e.category, e.amount, e.currency or "INR",
                       e.approved_at.strftime("%Y-%m-%d") if e.approved_at else "", e.id])
    summary_rows = [[n, g["email"], g["dept"], g["count"], g["total"]] for n, g in grouped.items()]
    summary_head = ["Employee", "Email", "Department", "Claims", "Total payable (INR)"]
    detail_head = ["Employee", "Email", "Expense", "Category", "Amount (INR)", "Original currency", "Approved on", "Expense ID"]
    if format == "csv":
        return csv_response(summary_head, summary_rows, "payroll-batch.csv")
    return xlsx_multi_response([("Payroll summary", summary_head, summary_rows), ("Claim detail", detail_head, detail)], "payroll-batch.xlsx")
