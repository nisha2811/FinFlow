from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Index, Integer, String, false, text, true
from sqlalchemy.orm import relationship

from app.core.time import utcnow
from app.db.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True)
    name = Column(String)
    email = Column(String, unique=True)
    password_hash = Column(String)
    role = Column(String)
    is_active = Column(Boolean, default=True, nullable=False)
    email_verified = Column(Boolean, default=True, nullable=False, server_default=true())
    manager_id = Column(String, ForeignKey("users.id"), nullable=True, index=True)

    department = Column(String, nullable=True)
    cost_center = Column(String, nullable=True)
    delegate_id = Column(String, ForeignKey("users.id"), nullable=True)
    delegate_until = Column(Date, nullable=True)

    email_on_decision = Column(Boolean, default=True, nullable=False, server_default=true())
    email_on_approval_needed = Column(Boolean, default=True, nullable=False, server_default=true())
    email_on_comment = Column(Boolean, default=True, nullable=False, server_default=true())
    email_digest = Column(Boolean, default=True, nullable=False, server_default=true())
    email_monthly_report = Column(Boolean, default=False, nullable=False, server_default=false())

    created_at = Column(DateTime, default=utcnow, nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    failed_login_attempts = Column(Integer, default=0, nullable=False, server_default=text("0"))
    locked_until = Column(DateTime, nullable=True)

    __table_args__ = (
        # Database-level guarantee that only one administrator can ever exist.
        Index(
            "uq_users_single_admin",
            "role",
            unique=True,
            sqlite_where=text("role = 'ADMIN'"),
            postgresql_where=text("role = 'ADMIN'"),
        ),
    )

    expenses = relationship("Expense", back_populates="employee")
    manager = relationship(
        "User",
        remote_side=[id],
        back_populates="team_members",
        foreign_keys=[manager_id],
    )
    team_members = relationship(
        "User",
        back_populates="manager",
        foreign_keys=[manager_id],
    )
