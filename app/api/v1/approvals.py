from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.db.database import get_db
from app.models.expense import Expense
from app.models.user import User
from app.schemas.expense import BulkDecisionRequest, CommentRequest, DecisionRequest
from app.services import approval_service
from app.services.access import Viewer

router = APIRouter(prefix="/approvals", tags=["Approvals"])
APPROVER_ROLES = ["MANAGER", "ADMIN"]


def _get(db: Session, expense_id: str) -> Expense:
    expense = db.query(Expense).filter(Expense.id == expense_id, Expense.deleted_at.is_(None)).first()
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    return expense


@router.post("/bulk")
def bulk_decision(request: BulkDecisionRequest, current_user: User = Depends(require_role(APPROVER_ROLES)), db: Session = Depends(get_db)):
    approve = request.action == "approve"
    if not approve and not (request.comment or "").strip():
        raise HTTPException(status_code=422, detail="Please give a reason when rejecting expenses")
    viewer = Viewer(db, current_user)
    succeeded, forwarded, failed = [], [], []
    for expense_id in dict.fromkeys(request.expense_ids):
        expense = db.query(Expense).filter(Expense.id == expense_id, Expense.deleted_at.is_(None)).first()
        if not expense or not viewer.sees(expense):
            failed.append({"id": expense_id, "reason": "Expense not found"})
            continue
        try:
            outcome = approval_service.decide(db, expense, current_user, approve, request.comment)
            (forwarded if outcome == "forwarded" else succeeded).append(expense_id)
        except HTTPException as exc:
            failed.append({"id": expense_id, "reason": exc.detail})
    db.commit()
    done = len(succeeded) + len(forwarded)
    note = f" ({len(forwarded)} forwarded for admin approval)" if forwarded else ""
    return {"message": f"{done} expense(s) {'approved' if approve else 'rejected'}{note}",
            "succeeded": succeeded + forwarded, "forwarded": forwarded, "failed": failed}


@router.post("/{expense_id}/approve")
def approve_expense(expense_id: str, request: DecisionRequest | None = None, current_user: User = Depends(require_role(APPROVER_ROLES)), db: Session = Depends(get_db)):
    outcome = approval_service.decide(db, _get(db, expense_id), current_user, True, request.comment if request else None)
    db.commit()
    message = "Approved - forwarded for final admin approval" if outcome == "forwarded" else "Expense approved successfully"
    return {"message": message, "outcome": outcome, "approved_by": current_user.name}


@router.post("/{expense_id}/reject")
def reject_expense(expense_id: str, request: DecisionRequest | None = None, current_user: User = Depends(require_role(APPROVER_ROLES)), db: Session = Depends(get_db)):
    approval_service.decide(db, _get(db, expense_id), current_user, False, request.comment if request else None)
    db.commit()
    return {"message": "Expense rejected successfully", "approved_by": current_user.name}


@router.post("/{expense_id}/request-info")
def request_info(expense_id: str, request: CommentRequest, current_user: User = Depends(require_role(APPROVER_ROLES)), db: Session = Depends(get_db)):
    approval_service.request_info(db, _get(db, expense_id), current_user, request.body)
    db.commit()
    return {"message": "Information requested from the employee"}
