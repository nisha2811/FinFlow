from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.database import get_db
from app.models.user import User
from app.services.audit_service import record_audit
from app.services.settings_service import SettingsUpdate, get_settings, public_settings, update_settings

router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get("/public")
def read_public(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return public_settings(db)


@router.get("")
def read_settings(current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return get_settings(db)


@router.put("")
def write_settings(patch: SettingsUpdate, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    values = patch.model_dump(exclude_none=True)
    result = update_settings(db, values)
    record_audit(db, "SETTINGS_UPDATED", "SETTINGS", None, current_user.id, {"changed": sorted(values)})
    db.commit()
    return result
