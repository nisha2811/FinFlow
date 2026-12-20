from sqlalchemy.orm import Query, contains_eager

from app.models.expense import Expense
from app.services.expense_service import apply_sort

EXPORT_HEADERS = [
    "Title", "Category", "Amount (INR)", "Original Amount", "Currency", "Status", "Employee", "Employee Email", "Department",
    "Expense Date", "Submitted On", "Reviewed By", "Reviewed On", "Reviewer Comment", "Paid On", "Payment Reference", "Report",
]


def expense_rows(query: Query):
    for e in apply_sort(query, "created_at", "desc").options(contains_eager(Expense.employee)).all():
        yield [
            e.title, e.category, e.amount, e.original_amount if e.original_amount is not None else e.amount, e.currency or "INR", e.status,
            e.employee.name if e.employee else "", e.employee.email if e.employee else "", (e.employee.department if e.employee else "") or "",
            e.expense_date.isoformat() if e.expense_date else "", e.created_at.strftime("%Y-%m-%d %H:%M") if e.created_at else "",
            e.approved_by or "", e.approved_at.strftime("%Y-%m-%d %H:%M") if e.approved_at else "", e.review_comment or "",
            e.paid_at.strftime("%Y-%m-%d") if e.paid_at else "", e.payment_reference or "", e.report.title if e.report else "",
        ]
