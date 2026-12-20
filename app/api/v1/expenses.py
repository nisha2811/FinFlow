import json
import math
import os
import uuid
from datetime import date
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, contains_eager, joinedload

from app.core.config import settings
from app.core.dependencies import get_current_user, require_admin, require_role
from app.core.files import csv_response, xlsx_response
from app.core.time import utcnow
from app.db.database import get_db
from app.models.audit_log import AuditLog
from app.models.expense import Expense
from app.models.misc import ExpenseComment, ExpenseReport
from app.models.user import User
from app.schemas.expense import CommentRequest, ExpenseCreate
from app.services import approval_service
from app.services.access import Viewer
from app.services.audit_service import record_audit
from app.services.expense_helpers import apply_fields, convert, parse_create, validate_category
from app.services.expense_service import apply_filters, apply_sort, parse_flags, scoped_query, serialize_expense, summarize
from app.services.export_rows import EXPORT_HEADERS, expense_rows
from app.services.jobs import purge_expense
from app.services.policy_service import evaluate
from app.services.settings_service import get_settings

router = APIRouter(prefix="/expenses", tags=["Expenses"])

ALLOWED_RECEIPT_TYPES = {".pdf": {"application/pdf"}, ".jpg": {"image/jpeg"}, ".jpeg": {"image/jpeg"}, ".png": {"image/png"}}
MAGIC_BYTES = {".pdf": (b"%PDF",), ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",), ".png": (b"\x89PNG\r\n\x1a\n",)}


class ExpenseFilters:
    def __init__(
        self,
        q: str | None = Query(None, max_length=100),
        status: str | None = Query(None, pattern="^(DRAFT|PENDING|NEEDS_INFO|APPROVED|PAID|REJECTED)$"),
        category: str | None = Query(None, max_length=50),
        employee_id: str | None = Query(None, max_length=64),
        department: str | None = Query(None, max_length=60),
        date_from: date | None = None,
        date_to: date | None = None,
        min_amount: float | None = Query(None, ge=0),
        max_amount: float | None = Query(None, ge=0),
    ):
        self.values = dict(q=q, status=status, category=category, employee_id=employee_id, department=department,
                           date_from=date_from, date_to=date_to, min_amount=min_amount, max_amount=max_amount)


# --------------------------------------------------------------------------- helpers
def _upload_dir() -> Path:
    path = Path(settings.UPLOAD_DIR)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _resolve_receipt(path: str | None) -> Path | None:
    if not path:
        return None
    candidate, base = Path(path).resolve(), Path(settings.UPLOAD_DIR).resolve()
    return candidate if base in candidate.parents and candidate.is_file() else None


def _delete_receipt(path: str | None) -> None:
    resolved = _resolve_receipt(path)
    if resolved:
        resolved.unlink(missing_ok=True)


def _save_receipt(file: UploadFile, expense_id: str) -> tuple[str, str]:
    original = os.path.basename(file.filename or "receipt")
    extension = os.path.splitext(original)[1].lower()
    if extension not in ALLOWED_RECEIPT_TYPES:
        raise HTTPException(status_code=400, detail="Only PDF, JPG, JPEG and PNG files are allowed")
    if file.content_type not in ALLOWED_RECEIPT_TYPES[extension]:
        raise HTTPException(status_code=400, detail="Uploaded file type does not match its extension")
    destination = _upload_dir() / f"{expense_id}_{uuid.uuid4().hex[:8]}{extension}"
    total, first = 0, True
    try:
        with open(destination, "wb") as buffer:
            while chunk := file.file.read(1024 * 1024):
                if first:
                    if not chunk.startswith(MAGIC_BYTES[extension]):
                        raise HTTPException(status_code=400, detail="File content does not match its type")
                    first = False
                total += len(chunk)
                if total > settings.max_receipt_bytes:
                    raise HTTPException(status_code=413, detail=f"Receipt must not exceed {settings.MAX_RECEIPT_SIZE_MB} MB")
                buffer.write(chunk)
        if total == 0:
            raise HTTPException(status_code=400, detail="The uploaded file is empty")
    except HTTPException:
        destination.unlink(missing_ok=True)
        raise
    return str(destination), original


def _get(db: Session, expense_id: str, viewer: Viewer, with_deleted: bool = False) -> Expense:
    expense = db.query(Expense).filter(Expense.id == expense_id).first()
    if not expense or (expense.deleted_at is not None and not with_deleted):
        raise HTTPException(status_code=404, detail="Expense not found")
    viewer.ensure_access(expense)
    return expense


def _require_editable(viewer: Viewer, expense: Expense) -> None:
    if not viewer.can_edit(expense):
        raise HTTPException(status_code=403 if expense.status in ("DRAFT", "PENDING", "NEEDS_INFO") else 400,
                            detail="This expense can no longer be changed" if expense.status not in ("DRAFT", "PENDING", "NEEDS_INFO") else "You cannot change this expense")


def _refresh_flags(db: Session, expense: Expense) -> None:
    employee = expense.employee
    result = evaluate(db, employee, expense.category, expense.amount, expense.expense_date, expense.id)
    expense.policy_flags = json.dumps(result["flags"])
    threshold = get_settings(db)["admin_approval_threshold"]
    expense.needs_admin = bool(threshold and expense.amount >= threshold)


# --------------------------------------------------------------------------- collection
@router.get("/meta/categories")
def list_categories(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = get_settings(db)
    return {"categories": s["categories"], "currencies": s["exchange_rates"]}


@router.post("")
def create_draft(request: ExpenseCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """JSON API: saves a draft. Attach a receipt, then call POST /{id}/submit."""
    if current_user.role != "EMPLOYEE":
        raise HTTPException(status_code=403, detail="Use create-with-receipt to file expenses for an employee")
    expense = Expense(id=str(uuid.uuid4()), status="DRAFT", employee_id=current_user.id)
    apply_fields(db, expense, request)
    db.add(expense)
    record_audit(db, "EXPENSE_DRAFT_SAVED", "EXPENSE", expense.id, current_user.id)
    db.commit()
    db.refresh(expense)
    return serialize_expense(expense, Viewer(db, current_user))


@router.get("")
def get_expenses(
    page: int = Query(1, ge=1, le=100_000),
    limit: int = Query(10, ge=1, le=100),
    sort_by: str = Query("created_at", pattern="^(created_at|amount|title|status|category|expense_date)$"),
    order: str = Query("desc", pattern="^(asc|desc)$"),
    filters: ExpenseFilters = Depends(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    viewer = Viewer(db, current_user)
    query = apply_filters(scoped_query(db, current_user, viewer), **filters.values)
    total = query.count()
    rows = (
        apply_sort(query, sort_by, order).options(contains_eager(Expense.employee), joinedload(Expense.report))
        .offset((page - 1) * limit).limit(limit).all()
    )
    return {"total": total, "page": page, "limit": limit, "pages": max(1, math.ceil(total / limit)),
            "summary": summarize(query), "data": [serialize_expense(e, viewer) for e in rows]}


def _export_query(db: Session, user: User, filters: ExpenseFilters):
    return apply_filters(scoped_query(db, user, include_drafts=False), **filters.values)


@router.get("/export/excel")
def export_excel(filters: ExpenseFilters = Depends(), current_user: User = Depends(require_role(["ADMIN", "MANAGER"])), db: Session = Depends(get_db)):
    return xlsx_response("Expenses", EXPORT_HEADERS, expense_rows(_export_query(db, current_user, filters)), "expenses.xlsx")


@router.get("/export/csv")
def export_csv(filters: ExpenseFilters = Depends(), current_user: User = Depends(require_role(["ADMIN", "MANAGER"])), db: Session = Depends(get_db)):
    return csv_response(EXPORT_HEADERS, expense_rows(_export_query(db, current_user, filters)), "expenses.csv")


@router.get("/trash")
def trash(current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    days = get_settings(db)["retention_days"]
    rows = (db.query(Expense).options(joinedload(Expense.employee), joinedload(Expense.report))
            .filter(Expense.deleted_at.isnot(None)).order_by(Expense.deleted_at.desc()).limit(200).all())
    return {"retention_days": days, "data": [serialize_expense(e) for e in rows]}


@router.post("/create-with-receipt")
def create_expense_with_receipt(
    title: str = Form(...),
    amount: float = Form(...),
    category: str = Form(...),
    currency: str = Form("INR"),
    description: str = Form(""),
    expense_date: date | None = Form(None),
    employee_id: str | None = Form(None),
    report_id: str | None = Form(None),
    save_as_draft: bool = Form(False),
    file: UploadFile | None = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = parse_create(title=title, amount=amount, category=category, currency=currency, description=description, expense_date=expense_date)
    on_behalf = current_user.role in ("ADMIN", "MANAGER")
    if on_behalf:
        if not employee_id:
            raise HTTPException(status_code=422, detail="Select the employee this expense belongs to")
        if save_as_draft:
            raise HTTPException(status_code=422, detail="Drafts can only be saved by the employee themselves")
    target_id = employee_id if on_behalf else current_user.id
    employee = db.query(User).filter(User.id == target_id, User.role == "EMPLOYEE", User.is_active.is_(True)).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Assigned employee not found")
    if current_user.role == "MANAGER" and employee.manager_id not in Viewer(db, current_user).covered_manager_ids:
        raise HTTPException(status_code=403, detail="Employee is outside your team")
    if file is None and not save_as_draft:
        raise HTTPException(status_code=422, detail="A receipt is required")
    if report_id:
        report = db.get(ExpenseReport, report_id)
        if not report or report.owner_id != employee.id or report.status != "DRAFT" or not save_as_draft:
            raise HTTPException(status_code=422, detail="Drafts can only be added to your own open expense report")

    expense = Expense(id=str(uuid.uuid4()), status="DRAFT", employee_id=employee.id, report_id=report_id or None)
    apply_fields(db, expense, data)
    if file is not None:
        expense.receipt_path, expense.receipt_filename = _save_receipt(file, expense.id)
    db.add(expense)
    db.flush()
    db.refresh(expense)

    if save_as_draft:
        record_audit(db, "EXPENSE_DRAFT_SAVED", "EXPENSE", expense.id, current_user.id)
    else:
        record_audit(db, "EXPENSE_CREATED_WITH_RECEIPT", "EXPENSE", expense.id, current_user.id)
        approval_service.submit_expense(db, expense, current_user)
        if current_user.id != employee.id:
            approval_service.notify(db, employee.id, "An expense was filed for you",
                                    f"{current_user.name} filed '{expense.title}' on your behalf.", f"/expense/{expense.id}", "EXPENSE_FILED")
    db.commit()
    return {"message": "Draft saved" if save_as_draft else "Expense created successfully", "id": expense.id,
            "status": expense.status, "flags": parse_flags(expense), "review_comment": expense.review_comment}


# --------------------------------------------------------------------------- single expense
@router.get("/{expense_id}")
def get_expense(expense_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    viewer = Viewer(db, current_user)
    return serialize_expense(_get(db, expense_id, viewer, with_deleted=current_user.role == "ADMIN"), viewer)


@router.get("/{expense_id}/timeline")
def get_expense_timeline(expense_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _get(db, expense_id, Viewer(db, current_user), with_deleted=True)
    rows = (db.query(AuditLog, User.name).outerjoin(User, AuditLog.user_id == User.id)
            .filter(AuditLog.entity_type == "EXPENSE", AuditLog.entity_id == expense_id).order_by(AuditLog.created_at.asc()).all())
    events = []
    for log, actor in rows:
        try:
            details = json.loads(log.details or "{}")
        except ValueError:
            details = {}
        events.append({"id": log.id, "action": log.action, "actor": actor or ("System" if log.action == "EXPENSE_ESCALATED" else None),
                       "created_at": log.created_at, "details": details})
    return events


@router.put("/{expense_id}")
def update_expense(expense_id: str, request: ExpenseCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    viewer = Viewer(db, current_user)
    expense = _get(db, expense_id, viewer)
    _require_editable(viewer, expense)
    apply_fields(db, expense, request)
    if expense.status != "DRAFT":
        _refresh_flags(db, expense)
    record_audit(db, "EXPENSE_UPDATED", "EXPENSE", expense.id, current_user.id)
    db.commit()
    db.refresh(expense)
    return serialize_expense(expense, viewer)


@router.post("/{expense_id}/submit")
def submit_draft(expense_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    viewer = Viewer(db, current_user)
    expense = _get(db, expense_id, viewer)
    if expense.employee_id != current_user.id or expense.status != "DRAFT":
        raise HTTPException(status_code=400, detail="Only your own drafts can be submitted")
    if not expense.receipt_path:
        raise HTTPException(status_code=422, detail="Attach a receipt before submitting")
    approval_service.submit_expense(db, expense, current_user)
    db.commit()
    return {"message": "Submitted", "id": expense.id, "status": expense.status, "flags": parse_flags(expense), "review_comment": expense.review_comment}


@router.delete("/{expense_id}")
def delete_expense(expense_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    viewer = Viewer(db, current_user)
    expense = _get(db, expense_id, viewer)
    _require_editable(viewer, expense)
    expense.deleted_at, expense.deleted_by = utcnow(), current_user.name
    record_audit(db, "EXPENSE_DELETED", "EXPENSE", expense.id, current_user.id, {"title": expense.title})
    db.commit()
    return {"message": "Expense moved to trash"}


@router.post("/{expense_id}/restore")
def restore_expense(expense_id: str, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    expense = db.query(Expense).filter(Expense.id == expense_id, Expense.deleted_at.isnot(None)).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found in trash")
    expense.deleted_at = expense.deleted_by = None
    record_audit(db, "EXPENSE_RESTORED", "EXPENSE", expense.id, current_user.id)
    db.commit()
    return {"message": "Expense restored"}


@router.delete("/{expense_id}/purge")
def purge(expense_id: str, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    expense = db.query(Expense).filter(Expense.id == expense_id, Expense.deleted_at.isnot(None)).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found in trash")
    purge_expense(db, expense, current_user.id)
    db.commit()
    return {"message": "Expense permanently deleted"}


@router.post("/{expense_id}/receipt")
def upload_receipt(expense_id: str, file: UploadFile = File(...), current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    viewer = Viewer(db, current_user)
    expense = _get(db, expense_id, viewer)
    _require_editable(viewer, expense)
    path, original = _save_receipt(file, expense_id)
    _delete_receipt(expense.receipt_path)
    expense.receipt_path, expense.receipt_filename = path, original
    record_audit(db, "RECEIPT_UPLOADED", "EXPENSE", expense.id, current_user.id)
    db.commit()
    return {"message": "Receipt uploaded successfully", "expense_id": expense_id, "file_name": original}


@router.get("/{expense_id}/receipt")
def view_receipt(expense_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    expense = _get(db, expense_id, Viewer(db, current_user), with_deleted=current_user.role == "ADMIN")
    resolved = _resolve_receipt(expense.receipt_path)
    if not resolved:
        raise HTTPException(status_code=404, detail="Receipt not found")
    return FileResponse(path=resolved, filename=expense.receipt_filename or resolved.name, content_disposition_type="inline")


# --------------------------------------------------------------------------- comments / info requests
def _comment_payload(c: ExpenseComment) -> dict:
    return {"id": c.id, "body": c.body, "kind": c.kind, "created_at": c.created_at,
            "author": c.author.name if c.author else None, "author_role": c.author.role if c.author else None, "author_id": c.user_id}


@router.get("/{expense_id}/comments")
def list_comments(expense_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _get(db, expense_id, Viewer(db, current_user), with_deleted=current_user.role == "ADMIN")
    rows = db.query(ExpenseComment).filter(ExpenseComment.expense_id == expense_id).order_by(ExpenseComment.created_at).all()
    return [_comment_payload(c) for c in rows]


@router.post("/{expense_id}/comments")
def post_comment(expense_id: str, request: CommentRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    expense = _get(db, expense_id, Viewer(db, current_user))
    if expense.status == "DRAFT":
        raise HTTPException(status_code=400, detail="Submit the expense before starting a discussion")
    comment = approval_service.add_comment(db, expense, current_user, request.body)
    db.commit()
    db.refresh(comment)
    return {"comment": _comment_payload(comment), "status": expense.status}
