import re
from datetime import date
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class UserRole(str, Enum):
    EMPLOYEE = "EMPLOYEE"
    MANAGER = "MANAGER"
    ADMIN = "ADMIN"


def validate_password_strength(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters")
    if len(value) > 128:
        raise ValueError("Password must not exceed 128 characters")
    if not re.search(r"[A-Z]", value):
        raise ValueError("Password must contain an uppercase letter")
    if not re.search(r"[a-z]", value):
        raise ValueError("Password must contain a lowercase letter")
    if not re.search(r"\d", value):
        raise ValueError("Password must contain a number")
    if not re.search(r"[^A-Za-z0-9]", value):
        raise ValueError("Password must contain a special character")
    return value


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = UserRole.EMPLOYEE
    department: Optional[str] = Field(default=None, max_length=60)
    cost_center: Optional[str] = Field(default=None, max_length=40)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        return value.strip()

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return validate_password_strength(value)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str
    role: str


class ManagerAssignment(BaseModel):
    manager_id: str


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    password: Optional[str] = None
    current_password: Optional[str] = None

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return validate_password_strength(value)

    @model_validator(mode="after")
    def _require_current_password(self):
        if self.password and not self.current_password:
            raise ValueError("Current password is required to set a new password")
        return self


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class EmailVerificationRequest(BaseModel):
    token: str = Field(min_length=1)


class ResetPasswordRequest(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return validate_password_strength(value)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, value: str, info) -> str:
        if info.data.get("password") != value:
            raise ValueError("Passwords do not match")
        return value


class UserAdminUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    department: Optional[str] = Field(default=None, max_length=60)
    cost_center: Optional[str] = Field(default=None, max_length=40)


class PreferencesUpdate(BaseModel):
    email_on_decision: Optional[bool] = None
    email_on_approval_needed: Optional[bool] = None
    email_on_comment: Optional[bool] = None
    email_digest: Optional[bool] = None
    email_monthly_report: Optional[bool] = None


class DelegationUpdate(BaseModel):
    delegate_id: Optional[str] = None
    until: Optional[date] = None
