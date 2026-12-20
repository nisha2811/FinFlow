import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.files import xlsx_response
from app.core.time import utcnow
from app.db.database import get_db
from app.models.expense import Expense
from app.models.misc import ExpenseReport
from app.models.user import User
from app.services import approval_service
from app.services.access import Viewer
from app.services.audit_service import record_audit
from app.services.export_rows import EXPORT_HEADERS
from app.services.expense_service import parse_flags, serialize_expense

router = APIRouter(prefix="/expense-reports", tags=["Expense reports"])


class ReportIn(BaseModel):
    title: str = Field(min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=500)


class AttachIn(BaseModel):
    expense_ids: list[str] = Field(min_length=1, max_length=50)


def _live(report: ExpenseReport) -> list[Expense]:
    return [e for e in report.expenses if e.deleted_at is None]


def _payload(report: ExpenseReport, viewer: Viewer | None = None, with_expenses: bool = False) -> dict:
    expenses = _live(report)
    data = {
        "id": report.id, "title": report.title, "description": report.description, "status": report.status,
        "owner_id": report.owner_id, "owner_name": report.owner.name if report.owner else None,
        "created_at": report.created_at, "submitted_at": report.submitted_at,
        "count": len(expenses), "total": round(sum(e.amount for e in expenses), 2),
        "by_status": {s: sum(1 for e in expenses if e.status == s) for s in {e.status for e in expenses}},
    }
    if with_expenses:
        data["expenses"] = [serialize_expense(e, viewer) for e in expenses]
    return data


def _owned_draft(db: Session, report_id: str, user: User) -> ExpenseReport:
    report = db.get(ExpenseReport, report_id)
    if not report or report.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Expense report not found")
    if report.status != "DRAFT":
        raise HTTPException(status_code=400, detail="This report has already been submitted")
    return report


@router.get("")
def list_reports(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(ExpenseReport).order_by(ExpenseReport.created_at.desc())
    if current_user.role == "EMPLOYEE":
        reports = query.filter(ExpenseReport.owner_id == current_user.id).all()
    else:
        viewer = Viewer(db, current_user)
        reports = [r for r in query.filter(ExpenseReport.status == "SUBMITTED").all() if any(viewer.sees(e) for e in _live(r))]
    return [_payload(r) for r in reports]


@router.post("")
def create_report(data: ReportIn, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role != "EMPLOYEE":
        raise HTTPException(status_code=403, detail="Only employees create expense reports")
    report = ExpenseReport(id=str(uuid.uuid4()), title=data.title.strip(), description=data.description, owner_id=current_user.id, status="DRAFT")
    db.add(report)
    record_audit(db, "REPORT_CREATED", "REPORT", report.id, current_user.id, {"title": report.title})
    db.commit()
    return _payload(report)


@router.get("/{report_id}")
def get_report(report_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = db.get(ExpenseReport, report_id)
    viewer = Viewer(db, current_user)
    if not report or not (report.owner_id == current_user.id or any(viewer.sees(e) for e in _live(report))):
        raise HTTPException(status_code=404, detail="Expense report not found")
    return _payload(report, viewer, with_expenses=True)


@router.put("/{report_id}")
def update_report(report_id: str, data: ReportIn, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = _owned_draft(db, report_id, current_user)
    report.title, report.description = data.title.strip(), data.description
    db.commit()
    return _payload(report)


@router.delete("/{report_id}")
def delete_report(report_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = _owned_draft(db, report_id, current_user)
    for expense in report.expenses:
        expense.report_id = None
    record_audit(db, "REPORT_DELETED", "REPORT", report.id, current_user.id)
    db.delete(report)
    db.commit()
    return {"message": "Report deleted; its expenses were kept as drafts"}


@router.post("/{report_id}/expenses")
def attach(report_id: str, data: AttachIn, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = _owned_draft(db, report_id, current_user)
    added = 0
    for expense_id in data.expense_ids:
        expense = db.query(Expense).filter(Expense.id == expense_id, Expense.employee_id == current_user.id, Expense.deleted_at.is_(None)).first()
        if not expense or expense.status != "DRAFT":
            raise HTTPException(status_code=422, detail="Only your own draft expenses can be added to a report")
        expense.report_id = report.id
        added += 1
    db.commit()
    return {"message": f"{added} expense(s) added", **_payload(report)}


@router.delete("/{report_id}/expenses/{expense_id}")
def detach(report_id: str, expense_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = _owned_draft(db, report_id, current_user)
    expense = db.query(Expense).filter(Expense.id == expense_id, Expense.report_id == report.id).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not in this report")
    expense.report_id = None
    db.commit()
    return {"message": "Expense removed from the report"}


@router.post("/{report_id}/submit")
def submit_report(report_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = _owned_draft(db, report_id, current_user)
    drafts = [e for e in _live(report) if e.status == "DRAFT"]
    if not drafts:
        raise HTTPException(status_code=422, detail="Add at least one draft expense before submitting")
    missing = [e.title for e in drafts if not e.receipt_path]
    if missing:
        raise HTTPException(status_code=422, detail="Attach receipts first: " + ", ".join(missing[:5]))
    for expense in drafts:
        approval_service.submit_expense(db, expense, current_user)
    report.status, report.submitted_at = "SUBMITTED", utcnow()
    record_audit(db, "REPORT_SUBMITTED", "REPORT", report.id, current_user.id, {"expenses": len(drafts)})
    db.commit()
    flagged = sum(1 for e in drafts if parse_flags(e))
    return {"message": f"Report submitted with {len(drafts)} expense(s)", "flagged": flagged, **_payload(report)}


@router.get("/{report_id}/export")
def export_report(report_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = db.get(ExpenseReport, report_id)
    viewer = Viewer(db, current_user)
    if not report or not (report.owner_id == current_user.id or any(viewer.sees(e) for e in _live(report))):
        raise HTTPException(status_code=404, detail="Expense report not found")
    rows = [[e.title, e.category, e.amount, e.original_amount or e.amount, e.currency or "INR", e.status,
             e.employee.name, e.employee.email, e.employee.department or "", e.expense_date.isoformat() if e.expense_date else "",
             e.created_at.strftime("%Y-%m-%d %H:%M") if e.created_at else "", e.approved_by or "", "", e.review_comment or "",
             e.paid_at.strftime("%Y-%m-%d") if e.paid_at else "", e.payment_reference or "", report.title] for e in _live(report) if viewer.sees(e)]
    return xlsx_response("Report", EXPORT_HEADERS, rows, f"{report.title[:30].replace(' ', '_')}.xlsx")
