"""production features: lockout tracking, expense dates/comments, notifications

Revision ID: d3f9a1c7e5b2
Revises: c92d7b8f31aa
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d3f9a1c7e5b2"
down_revision: Union[str, Sequence[str], None] = "c92d7b8f31aa"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("created_at", sa.DateTime(), nullable=True))
        batch.add_column(sa.Column("last_login_at", sa.DateTime(), nullable=True))
        batch.add_column(sa.Column("failed_login_attempts", sa.Integer(), nullable=False, server_default=sa.text("0")))
        batch.add_column(sa.Column("locked_until", sa.DateTime(), nullable=True))

    with op.batch_alter_table("expenses") as batch:
        batch.add_column(sa.Column("receipt_filename", sa.String(), nullable=True))
        batch.add_column(sa.Column("review_comment", sa.String(), nullable=True))
        batch.add_column(sa.Column("expense_date", sa.Date(), nullable=True))
        batch.add_column(sa.Column("created_at", sa.DateTime(), nullable=True))
        batch.add_column(sa.Column("updated_at", sa.DateTime(), nullable=True))
    op.execute("UPDATE users SET is_active = " + ("1" if op.get_bind().dialect.name == "sqlite" else "TRUE") + " WHERE is_active IS NULL")
    with op.batch_alter_table("users") as batch:
        batch.alter_column("is_active", existing_type=sa.Boolean(), nullable=False)
    op.create_index("ix_expenses_created_at", "expenses", ["created_at"])
    op.create_index("ix_expenses_status", "expenses", ["status"])
    op.create_index("ix_expenses_category", "expenses", ["category"])
    op.create_index("ix_expenses_employee_id", "expenses", ["employee_id"])

    op.create_table(
        "notifications",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("message", sa.String(), nullable=True),
        sa.Column("link", sa.String(), nullable=True),
        sa.Column("kind", sa.String(), nullable=True),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.text("0") if op.get_bind().dialect.name == "sqlite" else sa.false()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])
    op.create_index("ix_notifications_created_at", "notifications", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_notifications_created_at", table_name="notifications")
    op.drop_index("ix_notifications_user_id", table_name="notifications")
    op.drop_table("notifications")
    for name in ("ix_expenses_employee_id", "ix_expenses_category", "ix_expenses_status", "ix_expenses_created_at"):
        op.drop_index(name, table_name="expenses")
    with op.batch_alter_table("expenses") as batch:
        for col in ("updated_at", "created_at", "expense_date", "review_comment", "receipt_filename"):
            batch.drop_column(col)
    with op.batch_alter_table("users") as batch:
        for col in ("locked_until", "failed_login_attempts", "last_login_at", "created_at"):
            batch.drop_column(col)
