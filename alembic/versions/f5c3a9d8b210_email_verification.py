"""require email verification for self-registered accounts

Revision ID: f5c3a9d8b210
Revises: e4a2b7c91d03
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "f5c3a9d8b210"
down_revision: Union[str, Sequence[str], None] = "e4a2b7c91d03"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(
            sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.true())
        )


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("email_verified")
