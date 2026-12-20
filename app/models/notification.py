from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, text

from app.core.time import utcnow
from app.db.database import Base


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    message = Column(String, nullable=True)
    link = Column(String, nullable=True)
    kind = Column(String, nullable=True)
    is_read = Column(Boolean, default=False, nullable=False, server_default=text("0"))
    created_at = Column(DateTime, default=utcnow, nullable=False, index=True)
