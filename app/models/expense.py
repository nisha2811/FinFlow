from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, String, Text, false
from sqlalchemy.orm import relationship

from app.core.time import utcnow
from app.db.database import Base


class Expense(Base):
    __tablename__ = "expenses"

    id = Column(String, primary_key=True)
    title = Column(String)
    amount = Column(Float)
    category = Column(String, index=True)
    description = Column(String)
    status = Column(String, index=True)
    receipt_path = Column(String, nullable=True)
    receipt_filename = Column(String, nullable=True)
    employee_id = Column(String, ForeignKey("users.id"), index=True)
    approved_by = Column(String, nullable=True)
    approved_at = Column(DateTime, nullable=True)
    review_comment = Column(String, nullable=True)

    currency = Column(String, default="INR", nullable=True)
    original_amount = Column(Float, nullable=True)
    exchange_rate = Column(Float, nullable=True)

    awaiting = Column(String, nullable=True)  # MANAGER | ADMIN while PENDING
    needs_admin = Column(Boolean, default=False, nullable=False, server_default=false())
    manager_approved_by = Column(String, nullable=True)
    manager_approved_at = Column(DateTime, nullable=True)
    escalated_at = Column(DateTime, nullable=True)
    submitted_at = Column(DateTime, nullable=True)
    policy_flags = Column(Text, nullable=True)

    paid_at = Column(DateTime, nullable=True)
    paid_by = Column(String, nullable=True)
    payment_reference = Column(String, nullable=True)

    report_id = Column(String, ForeignKey("expense_reports.id"), nullable=True, index=True)
    deleted_at = Column(DateTime, nullable=True, index=True)
    deleted_by = Column(String, nullable=True)

    expense_date = Column(Date, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=True, index=True)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=True)

    employee = relationship("User", back_populates="expenses")
    report = relationship("ExpenseReport", back_populates="expenses")
