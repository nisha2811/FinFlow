import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.database import get_db
from app.models.misc import Budget, Policy
from app.models.user import User
from app.schemas.expense import PolicyCheckRequest
from app.services import policy_service
from app.services.access import Viewer
from app.services.audit_service import record_audit
from app.services.expense_helpers import convert, validate_category
from app.services.settings_service import get_settings

router = APIRouter(tags=["Policies & Budgets"])


class PolicyIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    category: str | None = None
    max_amount: float = Field(gt=0, le=100_000_000)
    action: str = Field(default="FLAG", pattern="^(FLAG|REJECT)$")
    is_active: bool = True

    @field_validator("category")
    @classmethod
    def _blank(cls, v):
        return v.strip() or None if v else None


class BudgetIn(BaseModel):
    name: str | None = Field(default=None, max_length=80)
    scope_type: str = Field(pattern="^(EMPLOYEE|TEAM|CATEGORY|ORG)$")
    scope_id: str | None = None
    category: str | None = None
    amount: float = Field(gt=0, le=1_000_000_000)
    is_active: bool = True


def _policy(p: Policy) -> dict:
    return {"id": p.id, "name": p.name, "category": p.category, "max_amount": p.max_amount, "action": p.action, "is_active": p.is_active}


# ----------------------------------------------------------------------- policies
@router.get("/policies")
def list_policies(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(Policy).order_by(Policy.created_at)
    if current_user.role != "ADMIN":
        query = query.filter(Policy.is_active.is_(True))
    return [_policy(p) for p in query.all()]


def _save_policy(db: Session, policy: Policy, data: PolicyIn) -> None:
    if data.category:
        data.category = validate_category(db, data.category)
    policy.name, policy.category, policy.max_amount, policy.action, policy.is_active = data.name.strip(), data.category, data.max_amount, data.action, data.is_active


@router.post("/policies")
def create_policy(data: PolicyIn, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    policy = Policy(id=str(uuid.uuid4()))
    _save_policy(db, policy, data)
    db.add(policy)
    record_audit(db, "POLICY_CREATED", "POLICY", policy.id, current_user.id, {"name": policy.name})
    db.commit()
    return _policy(policy)


@router.put("/policies/{policy_id}")
def update_policy(policy_id: str, data: PolicyIn, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    policy = db.get(Policy, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    _save_policy(db, policy, data)
    record_audit(db, "POLICY_UPDATED", "POLICY", policy.id, current_user.id, {"name": policy.name})
    db.commit()
    return _policy(policy)


@router.delete("/policies/{policy_id}")
def delete_policy(policy_id: str, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    policy = db.get(Policy, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    record_audit(db, "POLICY_DELETED", "POLICY", policy.id, current_user.id, {"name": policy.name})
    db.delete(policy)
    db.commit()
    return {"message": "Policy deleted"}


@router.post("/policies/check")
def check_claim(request: PolicyCheckRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Pre-submission check: what would happen to this claim? (limits + budget impact)."""
    employee = current_user
    if request.employee_id and current_user.role in ("ADMIN", "MANAGER"):
        employee = db.query(User).filter(User.id == request.employee_id, User.role == "EMPLOYEE").first()
        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found")
    elif current_user.role != "EMPLOYEE":
        raise HTTPException(status_code=422, detail="Select an employee")
    category = validate_category(db, request.category)
    inr, rate = convert(db, request.currency, request.amount)
    result = policy_service.evaluate(db, employee, category, inr, request.expense_date, request.expense_id)
    threshold = get_settings(db)["admin_approval_threshold"]
    return {**result, "amount_inr": inr, "rate": rate, "needs_admin": bool(threshold and inr >= threshold), "admin_threshold": threshold}


# ----------------------------------------------------------------------- budgets
def _validate_budget(db: Session, data: BudgetIn) -> None:
    if data.category:
        data.category = validate_category(db, data.category)
    if data.scope_type == "EMPLOYEE":
        if not db.query(User).filter(User.id == data.scope_id, User.role == "EMPLOYEE").first():
            raise HTTPException(status_code=422, detail="Choose an employee for an employee budget")
    elif data.scope_type == "TEAM":
        if not db.query(User).filter(User.id == data.scope_id, User.role == "MANAGER").first():
            raise HTTPException(status_code=422, detail="Choose a manager for a team budget")
    else:
        data.scope_id = None
        if data.scope_type == "CATEGORY" and not data.category:
            raise HTTPException(status_code=422, detail="Choose a category for a category budget")


@router.get("/budgets")
def budget_overview(month: str | None = Query(None, pattern=r"^\d{4}-\d{2}$"), current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    day = date(int(month[:4]), int(month[5:]), 1) if month else None
    budgets = policy_service.visible_budgets(db, current_user, Viewer(db, current_user))
    return [policy_service.usage_payload(db, b, day) for b in budgets]


@router.post("/budgets")
def create_budget(data: BudgetIn, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    _validate_budget(db, data)
    budget = Budget(id=str(uuid.uuid4()), **data.model_dump())
    db.add(budget)
    record_audit(db, "BUDGET_CREATED", "BUDGET", budget.id, current_user.id, {"amount": data.amount, "scope": data.scope_type})
    db.commit()
    return policy_service.usage_payload(db, budget)


@router.put("/budgets/{budget_id}")
def update_budget(budget_id: str, data: BudgetIn, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    budget = db.get(Budget, budget_id)
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    _validate_budget(db, data)
    for key, value in data.model_dump().items():
        setattr(budget, key, value)
    record_audit(db, "BUDGET_UPDATED", "BUDGET", budget.id, current_user.id, {"amount": data.amount})
    db.commit()
    return policy_service.usage_payload(db, budget)


@router.delete("/budgets/{budget_id}")
def delete_budget(budget_id: str, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    budget = db.get(Budget, budget_id)
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")
    record_audit(db, "BUDGET_DELETED", "BUDGET", budget.id, current_user.id)
    db.delete(budget)
    db.commit()
    return {"message": "Budget deleted"}
