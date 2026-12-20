"""Who can see / do what with an expense (including manager delegation)."""
from functools import cached_property

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.constants import EDITABLE
from app.core.time import utcnow
from app.models.expense import Expense
from app.models.user import User


class Viewer:
    def __init__(self, db: Session, user: User):
        self.db = db
        self.user = user

    @cached_property
    def covered_manager_ids(self) -> list[str]:
        """Managers whose teams this user reviews: themselves plus active delegators."""
        if self.user.role != "MANAGER":
            return []
        today = utcnow().date()
        delegators = (
            self.db.query(User.id)
            .filter(User.role == "MANAGER", User.is_active.is_(True), User.delegate_id == self.user.id, User.delegate_until >= today)
            .all()
        )
        return [self.user.id, *[d for (d,) in delegators]]

    def sees(self, expense: Expense) -> bool:
        if expense.deleted_at is not None and self.user.role != "ADMIN":
            return False
        if expense.employee_id == self.user.id:
            return True
        if expense.status == "DRAFT":
            return False
        if self.user.role == "ADMIN":
            return True
        return bool(
            self.user.role == "MANAGER" and expense.employee and expense.employee.manager_id in self.covered_manager_ids
        )

    def ensure_access(self, expense: Expense) -> None:
        if not self.sees(expense):
            raise HTTPException(status_code=403, detail="You are not authorized to access this expense")

    def can_review(self, expense: Expense) -> bool:
        if expense.status != "PENDING" or expense.deleted_at is not None or expense.employee_id == self.user.id:
            return False
        if self.user.role == "ADMIN":
            return True
        if self.user.role == "MANAGER":
            return (
                self.sees(expense)
                and effective_awaiting(expense) == "MANAGER"
            )
        return False

    def can_edit(self, expense: Expense) -> bool:
        if expense.deleted_at is not None or expense.status not in EDITABLE or not self.sees(expense):
            return False
        if expense.status == "PENDING" and expense.manager_approved_at is not None:
            return False
        if expense.employee_id == self.user.id:
            return True
        return expense.status != "DRAFT" and self.can_review(expense)

    def can_pay(self, expense: Expense) -> bool:
        return self.user.role == "ADMIN" and expense.status == "APPROVED" and expense.deleted_at is None


def effective_awaiting(expense: Expense) -> str | None:
    if expense.status != "PENDING":
        return None
    if expense.awaiting:
        return expense.awaiting
    return "MANAGER" if expense.employee and expense.employee.manager_id else "ADMIN"
