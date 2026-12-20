from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.models.expense import Expense
from app.schemas.expense import ExpenseCreate
from app.services.settings_service import get_settings


def validate_category(db: Session, category: str) -> str:
    match = next((c for c in get_settings(db)["categories"] if c.lower() == category.strip().lower()), None)
    if match is None:
        raise HTTPException(status_code=422, detail="Unknown category. Choose one from the list.")
    return match


def convert(db: Session, currency: str, amount: float) -> tuple[float, float]:
    """Return (amount in INR, rate)."""
    rates = get_settings(db)["exchange_rates"]
    code = currency.upper()
    if code not in rates:
        raise HTTPException(status_code=422, detail=f"Currency {code} is not enabled")
    inr = round(amount * rates[code], 2)
    if inr > 100_000_000:
        raise HTTPException(status_code=422, detail="Amount is too large")
    return inr, rates[code]


def parse_create(**fields) -> ExpenseCreate:
    try:
        return ExpenseCreate(**fields)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=[{"loc": e["loc"], "msg": e["msg"].removeprefix("Value error, ")} for e in exc.errors()],
        ) from exc


def apply_fields(db: Session, expense: Expense, data: ExpenseCreate) -> None:
    inr, rate = convert(db, data.currency, data.amount)
    expense.title, expense.category = data.title, validate_category(db, data.category)
    expense.description, expense.expense_date = data.description, data.expense_date
    expense.currency, expense.original_amount, expense.exchange_rate, expense.amount = data.currency, data.amount, rate, inr
