"""policies, budgets, multi-level approvals, payments, reports, comments, settings, outbox

Revision ID: e4a2b7c91d03
Revises: d3f9a1c7e5b2
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e4a2b7c91d03"
down_revision: Union[str, Sequence[str], None] = "d3f9a1c7e5b2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "expense_reports",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("owner_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("submitted_at", sa.DateTime(), nullable=True),
    )
    op.create_index("ix_expense_reports_owner_id", "expense_reports", ["owner_id"])

    with op.batch_alter_table("users") as b:
        b.add_column(sa.Column("department", sa.String(), nullable=True))
        b.add_column(sa.Column("cost_center", sa.String(), nullable=True))
        b.add_column(sa.Column("delegate_id", sa.String(), nullable=True))
        b.add_column(sa.Column("delegate_until", sa.Date(), nullable=True))
        for name in ("email_on_decision", "email_on_approval_needed", "email_on_comment", "email_digest"):
            b.add_column(sa.Column(name, sa.Boolean(), nullable=False, server_default=sa.true()))
        b.add_column(sa.Column("email_monthly_report", sa.Boolean(), nullable=False, server_default=sa.false()))
        b.create_foreign_key("fk_users_delegate", "users", ["delegate_id"], ["id"])

    with op.batch_alter_table("expenses") as b:
        b.add_column(sa.Column("currency", sa.String(), nullable=True, server_default="INR"))
        b.add_column(sa.Column("original_amount", sa.Float(), nullable=True))
        b.add_column(sa.Column("exchange_rate", sa.Float(), nullable=True))
        b.add_column(sa.Column("awaiting", sa.String(), nullable=True))
        b.add_column(sa.Column("needs_admin", sa.Boolean(), nullable=False, server_default=sa.false()))
        b.add_column(sa.Column("manager_approved_by", sa.String(), nullable=True))
        b.add_column(sa.Column("manager_approved_at", sa.DateTime(), nullable=True))
        b.add_column(sa.Column("escalated_at", sa.DateTime(), nullable=True))
        b.add_column(sa.Column("submitted_at", sa.DateTime(), nullable=True))
        b.add_column(sa.Column("policy_flags", sa.Text(), nullable=True))
        b.add_column(sa.Column("paid_at", sa.DateTime(), nullable=True))
        b.add_column(sa.Column("paid_by", sa.String(), nullable=True))
        b.add_column(sa.Column("payment_reference", sa.String(), nullable=True))
        b.add_column(sa.Column("report_id", sa.String(), nullable=True))
        b.add_column(sa.Column("deleted_at", sa.DateTime(), nullable=True))
        b.add_column(sa.Column("deleted_by", sa.String(), nullable=True))
        b.create_foreign_key("fk_expenses_report_id", "expense_reports", ["report_id"], ["id"])
    op.create_index("ix_expenses_report_id", "expenses", ["report_id"])
    op.create_index("ix_expenses_deleted_at", "expenses", ["deleted_at"])

    op.create_table(
        "policies",
        sa.Column("id", sa.String(), primary_key=True), sa.Column("name", sa.String(), nullable=False),
        sa.Column("category", sa.String(), nullable=True), sa.Column("max_amount", sa.Float(), nullable=False),
        sa.Column("action", sa.String(), nullable=False), sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "budgets",
        sa.Column("id", sa.String(), primary_key=True), sa.Column("name", sa.String(), nullable=True),
        sa.Column("scope_type", sa.String(), nullable=False), sa.Column("scope_id", sa.String(), nullable=True),
        sa.Column("category", sa.String(), nullable=True), sa.Column("amount", sa.Float(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()), sa.Column("created_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(), primary_key=True), sa.Column("value", sa.Text(), nullable=False), sa.Column("updated_at", sa.DateTime(), nullable=True),
    )
    op.create_table(
        "expense_comments",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("expense_id", sa.String(), sa.ForeignKey("expenses.id"), nullable=False),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("body", sa.Text(), nullable=False), sa.Column("kind", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_expense_comments_expense_id", "expense_comments", ["expense_id"])
    op.create_table(
        "email_outbox",
        sa.Column("id", sa.String(), primary_key=True), sa.Column("to_email", sa.String(), nullable=False),
        sa.Column("subject", sa.String(), nullable=False), sa.Column("html", sa.Text(), nullable=False),
        sa.Column("status", sa.String(), nullable=False), sa.Column("attempts", sa.Float(), nullable=False),
        sa.Column("last_error", sa.String(), nullable=True), sa.Column("attachment_name", sa.String(), nullable=True),
        sa.Column("attachment_data", sa.LargeBinary(), nullable=True), sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("sent_at", sa.DateTime(), nullable=True),
    )
    op.create_index("ix_email_outbox_status", "email_outbox", ["status"])


def downgrade() -> None:
    op.drop_table("email_outbox")
    op.drop_table("expense_comments")
    op.drop_table("app_settings")
    op.drop_table("budgets")
    op.drop_table("policies")
    op.drop_index("ix_expenses_deleted_at", table_name="expenses")
    op.drop_index("ix_expenses_report_id", table_name="expenses")
    with op.batch_alter_table("expenses") as b:
        b.drop_constraint("fk_expenses_report_id", type_="foreignkey")
        for col in ("deleted_by", "deleted_at", "report_id", "payment_reference", "paid_by", "paid_at", "policy_flags", "submitted_at",
                    "escalated_at", "manager_approved_at", "manager_approved_by", "needs_admin", "awaiting", "exchange_rate", "original_amount", "currency"):
            b.drop_column(col)
    with op.batch_alter_table("users") as b:
        b.drop_constraint("fk_users_delegate", type_="foreignkey")
        for col in ("email_monthly_report", "email_digest", "email_on_comment", "email_on_approval_needed", "email_on_decision",
                    "delegate_until", "delegate_id", "cost_center", "department"):
            b.drop_column(col)
    op.drop_index("ix_expense_reports_owner_id", table_name="expense_reports")
    op.drop_table("expense_reports")
