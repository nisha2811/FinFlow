from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, LargeBinary, String, Text, true
from sqlalchemy.orm import relationship

from app.core.time import utcnow
from app.db.database import Base


class Policy(Base):
    __tablename__ = "policies"
    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    category = Column(String, nullable=True)  # NULL = every category
    max_amount = Column(Float, nullable=False)
    action = Column(String, nullable=False, default="FLAG")  # FLAG | REJECT
    is_active = Column(Boolean, default=True, nullable=False, server_default=true())
    created_at = Column(DateTime, default=utcnow)


class Budget(Base):
    __tablename__ = "budgets"
    id = Column(String, primary_key=True)
    name = Column(String, nullable=True)
    scope_type = Column(String, nullable=False)  # EMPLOYEE | TEAM | CATEGORY | ORG
    scope_id = Column(String, nullable=True)  # user id (EMPLOYEE) / manager id (TEAM)
    category = Column(String, nullable=True)
    amount = Column(Float, nullable=False)  # monthly, INR
    is_active = Column(Boolean, default=True, nullable=False, server_default=true())
    created_at = Column(DateTime, default=utcnow)


class AppSetting(Base):
    __tablename__ = "app_settings"
    key = Column(String, primary_key=True)
    value = Column(Text, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


class ExpenseComment(Base):
    __tablename__ = "expense_comments"
    id = Column(String, primary_key=True)
    expense_id = Column(String, ForeignKey("expenses.id"), nullable=False, index=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False)
    body = Column(Text, nullable=False)
    kind = Column(String, nullable=False, default="COMMENT")  # COMMENT | INFO_REQUEST
    created_at = Column(DateTime, default=utcnow, nullable=False)
    author = relationship("User", foreign_keys=[user_id])


class ExpenseReport(Base):
    __tablename__ = "expense_reports"
    id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    description = Column(String, nullable=True)
    owner_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    status = Column(String, nullable=False, default="DRAFT")  # DRAFT | SUBMITTED
    created_at = Column(DateTime, default=utcnow, nullable=False)
    submitted_at = Column(DateTime, nullable=True)
    owner = relationship("User", foreign_keys=[owner_id])
    expenses = relationship("Expense", back_populates="report")


class EmailOutbox(Base):
    __tablename__ = "email_outbox"
    id = Column(String, primary_key=True)
    to_email = Column(String, nullable=False)
    subject = Column(String, nullable=False)
    html = Column(Text, nullable=False)
    status = Column(String, nullable=False, default="PENDING", index=True)  # PENDING | SENT | FAILED
    attempts = Column(Float, nullable=False, default=0)
    last_error = Column(String, nullable=True)
    attachment_name = Column(String, nullable=True)
    attachment_data = Column(LargeBinary, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    sent_at = Column(DateTime, nullable=True)
