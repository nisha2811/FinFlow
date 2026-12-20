import json

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.dependencies import require_role
from app.db.database import get_db
from app.models.audit_log import AuditLog
from app.models.user import User

router = APIRouter(prefix="/audit", tags=["Audit"])


@router.get("")
def get_audit_logs(
    page: int = Query(1, ge=1, le=100_000),
    limit: int = Query(25, ge=1, le=100),
    q: str | None = Query(None, max_length=100),
    action: str | None = Query(None, max_length=60),
    entity_type: str | None = Query(None, max_length=30),
    current_user: User = Depends(require_role(["ADMIN"])),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog, User.name, User.email).outerjoin(User, AuditLog.user_id == User.id)
    if action:
        query = query.filter(AuditLog.action == action)
    if entity_type:
        query = query.filter(AuditLog.entity_type == entity_type)
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.filter(
            or_(
                func.lower(AuditLog.action).like(like),
                func.lower(User.name).like(like),
                func.lower(User.email).like(like),
                func.lower(AuditLog.ip_address).like(like),
            )
        )
    total = query.count()
    rows = query.order_by(AuditLog.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    def parse(details):
        try:
            return json.loads(details) if details else {}
        except ValueError:
            return {}

    actions = [a for (a,) in db.query(AuditLog.action).distinct().order_by(AuditLog.action).all()]
    return {
        "total": total,
        "page": page,
        "limit": limit,
        "actions": actions,
        "data": [
            {
                "id": log.id,
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "user_id": log.user_id,
                "user_name": name,
                "user_email": email,
                "details": parse(log.details),
                "ip_address": log.ip_address,
                "created_at": log.created_at,
            }
            for log, name, email in rows
        ],
    }
