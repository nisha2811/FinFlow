from datetime import date

from pydantic import BaseModel, Field, field_validator

from app.core.time import utcnow


class ExpenseCreate(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    amount: float = Field(gt=0, le=10_000_000)  # in ``currency``
    currency: str = Field(default="INR", min_length=3, max_length=3)
    category: str = Field(min_length=2, max_length=50)
    description: str = Field(default="", max_length=2_000)
    expense_date: date | None = None

    @field_validator("title", "description", "category")
    @classmethod
    def _strip(cls, value: str) -> str:
        return value.strip()

    @field_validator("currency")
    @classmethod
    def _currency(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("amount")
    @classmethod
    def _round(cls, value: float) -> float:
        return round(value, 2)

    @field_validator("expense_date")
    @classmethod
    def _not_future(cls, value: date | None) -> date | None:
        if value and value > utcnow().date():
            raise ValueError("Expense date cannot be in the future")
        return value


class DecisionRequest(BaseModel):
    comment: str | None = Field(default=None, max_length=500)


class BulkDecisionRequest(BaseModel):
    expense_ids: list[str] = Field(min_length=1, max_length=50)
    action: str = Field(pattern="^(approve|reject)$")
    comment: str | None = Field(default=None, max_length=500)


class CommentRequest(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


class PolicyCheckRequest(BaseModel):
    category: str
    amount: float = Field(gt=0, le=10_000_000)
    currency: str = "INR"
    expense_date: date | None = None
    employee_id: str | None = None
    expense_id: str | None = None
