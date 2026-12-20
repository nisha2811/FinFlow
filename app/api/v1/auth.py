import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import OAuth2PasswordRequestForm
from jose import JWTError, jwt
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user, require_admin, require_role
from app.core.email import enqueue_verification_email, send_reset_email
from app.core.files import xlsx_response
from app.core.security import (
    burn_password_check,
    create_access_token,
    create_email_verification_token,
    create_reset_token,
    hash_password,
    reset_token_matches,
    verify_password,
)
from app.core.time import utcnow
from app.db.database import get_db
from app.models.user import User
from app.schemas.user import (
    DelegationUpdate,
    EmailVerificationRequest,
    ForgotPasswordRequest,
    ManagerAssignment,
    PreferencesUpdate,
    ProfileUpdate,
    ResetPasswordRequest,
    UserAdminUpdate,
    UserCreate,
)
from app.services.audit_service import record_audit
from app.services.access import Viewer
from app.services.notification_service import notify
from app.services.settings_service import get_settings

router = APIRouter(prefix="/auth", tags=["Authentication"])

MAX_TEAM_SIZE = 10
PREFERENCE_KEYS = ("email_on_decision", "email_on_approval_needed", "email_on_comment", "email_digest", "email_monthly_report")


def _find_user_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()


def _user_payload(user: User) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "manager_id": user.manager_id,
        "manager_name": user.manager.name if user.manager else None,
        "department": user.department,
        "cost_center": user.cost_center,
        "delegate_id": user.delegate_id,
        "delegate_until": user.delegate_until,
        "preferences": {k: getattr(user, k) for k in PREFERENCE_KEYS},
        "created_at": user.created_at,
        "last_login_at": user.last_login_at,
    }


# --------------------------------------------------------------------------- #
# Password recovery
# --------------------------------------------------------------------------- #
@router.post("/forgot-password")
async def forgot_password(request: ForgotPasswordRequest, db: Session = Depends(get_db)):
    if not settings.mail_enabled:
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this server")
    generic = {"message": "If an account exists for that email, a reset link has been sent."}
    user = _find_user_by_email(db, str(request.email))
    if not user or not user.is_active:
        return generic

    token = create_reset_token(user.email, user.password_hash)
    link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password/{token}"
    await send_reset_email(user.email, link)  # failures are logged, never revealed
    record_audit(db, "PASSWORD_RESET_REQUESTED", "USER", user.id, user.id)
    db.commit()
    return generic


@router.post("/resend-verification")
def resend_verification(request: ForgotPasswordRequest, db: Session = Depends(get_db)):
    generic = {"message": "If the account needs verification, a verification link has been sent."}
    if not settings.mail_enabled:
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this server")
    user = _find_user_by_email(db, str(request.email))
    if user and user.is_active and not user.email_verified:
        token = create_email_verification_token(user.email)
        if not enqueue_verification_email(db, user, token):
            db.rollback()
            raise HTTPException(status_code=503, detail="The verification email could not be queued")
        db.commit()
    return generic


@router.post("/verify-email")
def verify_email(request: EmailVerificationRequest, db: Session = Depends(get_db)):
    token = request.token
    invalid = HTTPException(status_code=400, detail="This verification link is invalid or has expired")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError as exc:
        raise invalid from exc
    if payload.get("type") != "email_verification":
        raise invalid

    email = payload.get("sub")
    if not isinstance(email, str) or not email:
        raise invalid
    user = _find_user_by_email(db, email)
    if not user or not user.is_active or user.email_verified:
        raise invalid
    user.email_verified = True
    record_audit(db, "USER_EMAIL_VERIFIED", "USER", user.id, user.id)
    db.commit()
    return {"message": "Email verified. You can now sign in."}


@router.post("/reset-password")
def reset_password(request: ResetPasswordRequest, db: Session = Depends(get_db)):
    invalid = HTTPException(status_code=400, detail="This reset link is invalid or has expired")
    try:
        payload = jwt.decode(request.token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError as exc:
        raise invalid from exc
    if payload.get("type") != "reset":
        raise invalid

    user = _find_user_by_email(db, payload.get("sub", ""))
    if not user or not user.is_active or not reset_token_matches(payload, user.password_hash):
        raise invalid

    user.password_hash = hash_password(request.password)
    user.failed_login_attempts = 0
    user.locked_until = None
    record_audit(db, "PASSWORD_RESET", "USER", user.id, user.id)
    db.commit()
    return {"message": "Password updated successfully"}


# --------------------------------------------------------------------------- #
# Registration / login
# --------------------------------------------------------------------------- #
@router.post("/register")
def register(request: UserCreate, db: Session = Depends(get_db)):
    if request.role.value not in {"EMPLOYEE", "MANAGER"}:
        raise HTTPException(status_code=403, detail="Administrator accounts cannot self-register")
    if request.role.value == "MANAGER" and not settings.ALLOW_MANAGER_SELF_REGISTRATION:
        raise HTTPException(status_code=403, detail="Manager accounts are created by an administrator")
    if not settings.mail_enabled:
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this server")

    email = str(request.email).strip().lower()
    if _find_user_by_email(db, email):
        raise HTTPException(status_code=400, detail="Unable to process request")

    user = User(
        id=str(uuid.uuid4()),
        name=request.name,
        email=email,
        password_hash=hash_password(request.password),
        role=request.role.value,
        is_active=True,
        email_verified=False,
    )
    # db.add(user)
    # record_audit(db, "USER_REGISTERED", "USER", user.id, user.id, {"role": user.role})
    # token = create_email_verification_token(user.email)
    # if not enqueue_verification_email(db, user, token):
    #     db.rollback()
    #     raise HTTPException(status_code=503, detail="The verification email could not be queued")
    # db.commit()
    
    
    db.add(user)
    db.flush()

    record_audit(
        db,
        "USER_REGISTERED",
        "USER",
        user.id,
        user.id,
        {"role": user.role},
    )

    token = create_email_verification_token(user.email)

    if not enqueue_verification_email(db, user, token):
        db.rollback()
        raise HTTPException(
            status_code=503,
            detail="The verification email could not be queued",
        )

    db.commit()

    return {"message": "Account created. Check your email to verify your address before signing in."}


@router.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = _find_user_by_email(db, form_data.username)
    now = utcnow()
    rules = get_settings(db)

    if user and user.locked_until and user.locked_until > now:
        minutes = max(1, int((user.locked_until - now).total_seconds() // 60) + 1)
        raise HTTPException(
            status_code=429,
            detail=f"Too many failed attempts. Try again in {minutes} minute{'s' if minutes != 1 else ''}.",
        )

    if not user:
        burn_password_check(form_data.password)
        record_audit(db, "LOGIN_FAILED", "USER", None, None, {"reason": "unknown_account"})
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user.is_active or not verify_password(form_data.password, user.password_hash):
        if user.is_active:
            user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
            if user.failed_login_attempts >= rules["login_max_attempts"]:
                user.locked_until = now + timedelta(minutes=rules["login_lockout_minutes"])
                user.failed_login_attempts = 0
                record_audit(db, "ACCOUNT_LOCKED", "USER", user.id, user.id)
        record_audit(db, "LOGIN_FAILED", "USER", user.id, user.id)
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user.email_verified:
        raise HTTPException(status_code=403, detail="Verify your email address before signing in.")

    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = now
    record_audit(db, "USER_LOGIN", "USER", user.id, user.id)
    db.commit()

    token = create_access_token({"sub": user.id, "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "id": user.id,
        "role": user.role,
        "name": user.name,
        "email": user.email,
    }


# --------------------------------------------------------------------------- #
# Profile
# --------------------------------------------------------------------------- #
@router.get("/profile")
def get_profile(current_user: User = Depends(get_current_user)):
    return _user_payload(current_user)


@router.put("/profile")
def update_profile(
    profile: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user = db.query(User).filter(User.id == current_user.id).first()

    if profile.password:
        if not verify_password(profile.current_password or "", user.password_hash):
            raise HTTPException(status_code=400, detail="Current password is incorrect")
        user.password_hash = hash_password(profile.password)

    user.name = profile.name
    record_audit(db, "PROFILE_UPDATED", "USER", user.id, user.id, {"password_changed": bool(profile.password)})
    db.commit()
    db.refresh(user)
    return {"message": "Profile updated successfully", "name": user.name, "email": user.email}


@router.delete("/profile")
def delete_profile(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    user = db.query(User).filter(User.id == current_user.id).first()
    if user.role == "ADMIN":
        raise HTTPException(status_code=403, detail="The FinFlow administrator account cannot be deactivated.")
    user.is_active = False
    record_audit(db, "ACCOUNT_DEACTIVATED", "USER", user.id, user.id)
    db.commit()
    return {"message": "Profile deleted successfully"}


# --------------------------------------------------------------------------- #
# Teams
# --------------------------------------------------------------------------- #
def _employee_query(db: Session, current_user: User, q: str | None = None):
    query = db.query(User).filter(User.role == "EMPLOYEE", User.is_active.is_(True))
    if current_user.role == "MANAGER":
        query = query.filter(User.manager_id.in_(Viewer(db, current_user).covered_manager_ids))
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.filter(or_(func.lower(User.name).like(like), func.lower(User.email).like(like)))
    return query


@router.get("/employees")
def get_employees(
    q: str | None = Query(None, max_length=100),
    current_user: User = Depends(require_role(["ADMIN", "MANAGER"])),
    db: Session = Depends(get_db),
):
    employees = _employee_query(db, current_user, q).order_by(User.name).all()
    return [
        {
            "id": e.id,
            "name": e.name,
            "email": e.email,
            "role": e.role,
            "manager_id": e.manager_id,
            "manager_name": e.manager.name if e.manager else None,
        }
        for e in employees
    ]


@router.get("/employees/export")
def export_employees(
    current_user: User = Depends(require_role(["ADMIN", "MANAGER"])),
    db: Session = Depends(get_db),
):
    rows = [
        [
            e.name,
            e.email,
            e.id,
            e.manager.name if e.manager else "Unassigned",
            e.manager.email if e.manager else "-",
        ]
        for e in _employee_query(db, current_user).order_by(User.name).all()
    ]
    return xlsx_response(
        "Employees",
        ["Employee Name", "Employee Email", "Employee ID", "Assigned Manager", "Manager Email"],
        rows,
        "employees.xlsx",
    )


@router.get("/team")
def get_my_team(current_user: User = Depends(require_role(["MANAGER", "EMPLOYEE"]))):
    if current_user.role == "EMPLOYEE":
        manager = current_user.manager
        return {"manager": {"id": manager.id, "name": manager.name, "email": manager.email} if manager else None}

    return {
        "manager": {"id": current_user.id, "name": current_user.name, "email": current_user.email},
        "capacity": MAX_TEAM_SIZE,
        "employees": [
            {"id": e.id, "name": e.name, "email": e.email}
            for e in current_user.team_members
            if e.is_active
        ],
    }


# --------------------------------------------------------------------------- #
# Administration
# --------------------------------------------------------------------------- #
@router.get("/users")
def get_all_users(
    q: str | None = Query(None, max_length=100),
    role: str | None = Query(None, pattern="^(EMPLOYEE|MANAGER|ADMIN)$"),
    is_active: bool | None = None,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(User)
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.filter(or_(func.lower(User.name).like(like), func.lower(User.email).like(like)))
    if role:
        query = query.filter(User.role == role)
    if is_active is not None:
        query = query.filter(User.is_active.is_(is_active))
    return [_user_payload(u) for u in query.order_by(User.role, User.name).all()]


@router.post("/users")
def create_managed_user(
    request: UserCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if request.role.value not in {"EMPLOYEE", "MANAGER"}:
        raise HTTPException(status_code=400, detail="Administrators cannot create another administrator")
    email = str(request.email).strip().lower()
    if _find_user_by_email(db, email):
        raise HTTPException(status_code=400, detail="A user with this email already exists")

    user = User(
        id=str(uuid.uuid4()),
        name=request.name,
        email=email,
        password_hash=hash_password(request.password),
        role=request.role.value,
        department=(request.department or "").strip() or None,
        cost_center=(request.cost_center or "").strip() or None,
    )
    db.add(user)
    record_audit(db, "USER_CREATED_BY_ADMIN", "USER", user.id, current_user.id, {"role": user.role})
    notify(db, user.id, "Welcome to FinFlow", "Your account has been created by an administrator.", "/profile", "WELCOME")
    db.commit()
    return {"message": "User created successfully", "id": user.id, "role": user.role}


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    is_active: bool,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role == "ADMIN":
        raise HTTPException(status_code=403, detail="The administrator account cannot be deactivated or modified.")
    user.is_active = is_active
    if is_active:
        user.failed_login_attempts = 0
        user.locked_until = None
    record_audit(
        db,
        "USER_ACTIVATED" if is_active else "USER_DEACTIVATED",
        "USER",
        user.id,
        current_user.id,
        {"role": user.role},
    )
    db.commit()
    return {"message": "User status updated successfully", "id": user.id, "is_active": user.is_active}


@router.post("/users/{user_id}/send-reset")
async def send_user_reset(
    user_id: str,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role == "ADMIN":
        raise HTTPException(status_code=403, detail="The administrator account cannot be modified.")
    if not settings.mail_enabled:
        raise HTTPException(status_code=503, detail="Email delivery is not configured on this server")

    token = create_reset_token(user.email, user.password_hash)
    link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password/{token}"
    if not await send_reset_email(user.email, link):
        raise HTTPException(status_code=502, detail="The reset email could not be delivered")
    record_audit(db, "PASSWORD_RESET_SENT_BY_ADMIN", "USER", user.id, current_user.id)
    db.commit()
    return {"message": "Password reset email sent"}


@router.put("/employees/{employee_id}/manager")
def assign_manager(
    employee_id: str,
    assignment: ManagerAssignment,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    employee = db.query(User).filter(User.id == employee_id, User.role == "EMPLOYEE").first()
    manager = db.query(User).filter(User.id == assignment.manager_id, User.role == "MANAGER").first()
    if not employee or not manager:
        raise HTTPException(status_code=404, detail="Employee or manager not found")
    assigned = (
        db.query(User)
        .filter(User.manager_id == manager.id, User.role == "EMPLOYEE", User.is_active.is_(True))
        .count()
    )
    if employee.manager_id != manager.id and assigned >= MAX_TEAM_SIZE:
        raise HTTPException(status_code=409, detail=f"A manager cannot have more than {MAX_TEAM_SIZE} employees")
    employee.manager_id = manager.id
    record_audit(db, "EMPLOYEE_ASSIGNED", "USER", employee.id, current_user.id, {"manager_id": manager.id})
    notify(db, employee.id, "You have a new manager", f"{manager.name} is now your manager.", "/profile", "ASSIGNMENT")
    notify(db, manager.id, "New team member", f"{employee.name} joined your team.", "/my-employees", "ASSIGNMENT")
    db.commit()
    return {"message": "Employee assigned successfully", "employee_id": employee.id, "manager_id": manager.id}


@router.delete("/employees/{employee_id}/manager")
def unassign_manager(
    employee_id: str,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    employee = db.query(User).filter(User.id == employee_id, User.role == "EMPLOYEE").first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    employee.manager_id = None
    record_audit(db, "EMPLOYEE_UNASSIGNED", "USER", employee.id, current_user.id)
    db.commit()
    return {"message": "Employee unassigned successfully", "employee_id": employee.id}


@router.patch("/users/{user_id}")
def update_user(user_id: str, data: UserAdminUpdate, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if data.name is not None:
        user.name = data.name.strip()
    if data.department is not None:
        user.department = data.department.strip() or None
    if data.cost_center is not None:
        user.cost_center = data.cost_center.strip() or None
    record_audit(db, "USER_UPDATED", "USER", user.id, current_user.id, data.model_dump(exclude_none=True))
    db.commit()
    return _user_payload(user)


@router.get("/preferences")
def get_preferences(current_user: User = Depends(get_current_user)):
    return {k: getattr(current_user, k) for k in PREFERENCE_KEYS} | {"email_configured": settings.mail_enabled}


@router.put("/preferences")
def update_preferences(data: PreferencesUpdate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == current_user.id).first()
    for key, value in data.model_dump(exclude_none=True).items():
        setattr(user, key, value)
    db.commit()
    return {k: getattr(user, k) for k in PREFERENCE_KEYS}


@router.get("/managers")
def list_managers(current_user: User = Depends(require_role(["MANAGER", "ADMIN"])), db: Session = Depends(get_db)):
    managers = db.query(User).filter(User.role == "MANAGER", User.is_active.is_(True), User.id != current_user.id).order_by(User.name).all()
    return [{"id": m.id, "name": m.name, "email": m.email} for m in managers]


@router.get("/delegation")
def get_delegation(current_user: User = Depends(require_role(["MANAGER"])), db: Session = Depends(get_db)):
    today = utcnow().date()
    delegate = db.get(User, current_user.delegate_id) if current_user.delegate_id else None
    active = bool(delegate and current_user.delegate_until and current_user.delegate_until >= today)
    covering = db.query(User).filter(User.role == "MANAGER", User.delegate_id == current_user.id, User.delegate_until >= today).all()
    return {
        "delegate_id": current_user.delegate_id if active else None,
        "delegate_name": delegate.name if active else None,
        "until": current_user.delegate_until if active else None,
        "covering": [{"id": m.id, "name": m.name, "until": m.delegate_until} for m in covering],
    }


@router.put("/delegation")
def set_delegation(data: DelegationUpdate, current_user: User = Depends(require_role(["MANAGER"])), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == current_user.id).first()
    if not data.delegate_id:
        user.delegate_id, user.delegate_until = None, None
        record_audit(db, "DELEGATION_CLEARED", "USER", user.id, user.id)
        db.commit()
        return {"message": "Delegation ended"}
    if data.delegate_id == user.id:
        raise HTTPException(status_code=422, detail="You cannot delegate to yourself")
    delegate = db.query(User).filter(User.id == data.delegate_id, User.role == "MANAGER", User.is_active.is_(True)).first()
    if not delegate:
        raise HTTPException(status_code=422, detail="Choose an active manager as your delegate")
    if not data.until or data.until < utcnow().date():
        raise HTTPException(status_code=422, detail="Choose an end date that is today or later")
    user.delegate_id, user.delegate_until = delegate.id, data.until
    record_audit(db, "DELEGATION_SET", "USER", user.id, user.id, {"delegate": delegate.name, "until": data.until.isoformat()})
    notify(db, delegate.id, "You are covering approvals", f"{user.name} delegated expense approvals to you until {data.until:%d %b %Y}.", "/approvals", "DELEGATION")
    db.commit()
    return {"message": f"Approvals delegated to {delegate.name} until {data.until:%d %b %Y}"}
