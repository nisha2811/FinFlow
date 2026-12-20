import json

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.config import settings as env
from app.core.constants import DEFAULT_CATEGORIES, DEFAULT_EXCHANGE_RATES
from app.models.misc import AppSetting


def defaults() -> dict:
    return {
        "categories": list(DEFAULT_CATEGORIES),
        "exchange_rates": dict(DEFAULT_EXCHANGE_RATES),
        "admin_approval_threshold": 25000.0,  # claims at/above need admin sign-off too; 0 disables
        "escalation_days": 3,  # unanswered manager approvals escalate to admin; 0 disables
        "login_max_attempts": env.LOGIN_MAX_ATTEMPTS,
        "login_lockout_minutes": env.LOGIN_LOCKOUT_MINUTES,
        "retention_days": 30,  # soft-deleted expenses are purged after N days
        "audit_retention_days": 0,  # 0 = keep audit log forever
        "budget_warning_percent": 80,
        "digest_hour_utc": 4,
    }


class SettingsUpdate(BaseModel):
    categories: list[str] | None = Field(default=None, min_length=1, max_length=40)
    exchange_rates: dict[str, float] | None = None
    admin_approval_threshold: float | None = Field(default=None, ge=0, le=100_000_000)
    escalation_days: int | None = Field(default=None, ge=0, le=60)
    login_max_attempts: int | None = Field(default=None, ge=3, le=20)
    login_lockout_minutes: int | None = Field(default=None, ge=1, le=1440)
    retention_days: int | None = Field(default=None, ge=1, le=3650)
    audit_retention_days: int | None = Field(default=None, ge=0, le=3650)
    budget_warning_percent: int | None = Field(default=None, ge=10, le=99)
    digest_hour_utc: int | None = Field(default=None, ge=0, le=23)

    @field_validator("categories")
    @classmethod
    def _categories(cls, value):
        cleaned = []
        for item in value or []:
            name = item.strip()
            if not 2 <= len(name) <= 40:
                raise ValueError("Category names must be 2-40 characters")
            if name.lower() not in [c.lower() for c in cleaned]:
                cleaned.append(name)
        return cleaned

    @field_validator("exchange_rates")
    @classmethod
    def _rates(cls, value):
        if value is None:
            return value
        out = {}
        for code, rate in value.items():
            code = code.strip().upper()
            if len(code) != 3 or not code.isalpha():
                raise ValueError(f"Invalid currency code: {code}")
            if not 0 < rate < 1_000_000:
                raise ValueError(f"Invalid rate for {code}")
            out[code] = round(rate, 6)
        out["INR"] = 1.0
        return out


def get_settings(db: Session) -> dict:
    result = defaults()
    for row in db.query(AppSetting).all():
        try:
            result[row.key] = json.loads(row.value)
        except ValueError:
            continue
    return result


def update_settings(db: Session, patch: dict) -> dict:
    for key, value in patch.items():
        row = db.get(AppSetting, key)
        if row:
            row.value = json.dumps(value)
        else:
            db.add(AppSetting(key=key, value=json.dumps(value)))
    db.flush()
    return get_settings(db)


def get_marker(db: Session, key: str) -> str | None:
    row = db.get(AppSetting, f"_marker_{key}")
    return row.value if row else None


def set_marker(db: Session, key: str, value: str) -> None:
    row = db.get(AppSetting, f"_marker_{key}")
    if row:
        row.value = value
    else:
        db.add(AppSetting(key=f"_marker_{key}", value=value))


def public_settings(db: Session) -> dict:
    s = get_settings(db)
    return {k: s[k] for k in ("categories", "exchange_rates", "admin_approval_threshold", "escalation_days", "budget_warning_percent")}
