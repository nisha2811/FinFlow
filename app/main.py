import asyncio
import logging
import uuid
from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1.approvals import router as approval_router
from app.api.v1.audit import router as audit_router
from app.api.v1.auth import router as auth_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.expense_reports import router as expense_reports_router
from app.api.v1.expenses import router as expense_router
from app.api.v1.payments import router as payments_router
from app.api.v1.policies import router as policies_router
from app.api.v1.settings import router as settings_router
from app.api.v1.notifications import router as notification_router
from app.api.v1.reports import router as reports_router
from app.core.config import settings
from app.core.rate_limit import RateLimitMiddleware
from app.core.request_context import client_ip_var, request_id_var
from app.db.backfill import backfill
from app.db.database import Base, SessionLocal, engine
from app.services.admin_bootstrap import ensure_single_admin, validate_admin_settings
from app.services.jobs import job_loop

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("expense_management")


@asynccontextmanager
async def lifespan(_: FastAPI):
    validate_admin_settings()
    if settings.is_production_like and settings.cors_origins == ["*"]:
        raise RuntimeError("CORS_ORIGINS must list explicit origins in production")

    if settings.AUTO_CREATE_TABLES and not settings.is_production_like:
        Base.metadata.create_all(bind=engine)
        logger.info("Local database tables initialised")
    else:
        logger.info("Database schema is managed by Alembic (run: alembic upgrade head)")

    db = SessionLocal()
    try:
        backfill(db)
        if settings.AUTO_SEED_ADMIN:
            ensure_single_admin(db)
    except Exception:  # noqa: BLE001 - never block start-up on seeding problems
        logger.exception("Start-up data tasks failed")
    finally:
        db.close()

    worker = asyncio.create_task(job_loop()) if settings.BACKGROUND_JOBS_ENABLED else None
    yield
    if worker:
        worker.cancel()


app = FastAPI(
    title="FinFlow Expense Management API",
    version="2.1.0",
    description="Expense tracking, approval workflow and analytics platform",
    lifespan=lifespan,
    docs_url=None if settings.is_production_like else "/docs",
    redoc_url=None if settings.is_production_like else "/redoc",
    openapi_url=None if settings.is_production_like else "/openapi.json",
)

app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    RateLimitMiddleware,
    limit=settings.RATE_LIMIT_PER_MINUTE,
    auth_limit=settings.AUTH_RATE_LIMIT_PER_MINUTE,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
    expose_headers=["Content-Disposition", "X-Request-ID"],
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    client_ip_var.set(request.client.host if request.client else None)
    request_id_var.set(request_id)
    start = perf_counter()
    response = await call_next(request)
    elapsed = (perf_counter() - start) * 1000

    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    if settings.is_production_like:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    logger.info(
        "[%s] %s %s -> %s in %.0fms", request_id, request.method, request.url.path, response.status_code, elapsed
    )
    return response


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok"}


@app.get("/health/ready", tags=["System"])
def readiness_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        logger.exception("Readiness check failed")
        return JSONResponse(status_code=503, content={"status": "unavailable"})
    return {"status": "ready", "version": app.version}


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail}, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = [
        {"loc": e.get("loc"), "msg": str(e.get("msg", "")).removeprefix("Value error, ")}
        for e in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errors})


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


for router in (
    auth_router,
    expense_router,
    approval_router,
    audit_router,
    dashboard_router,
    reports_router,
    notification_router,
    policies_router,
    payments_router,
    settings_router,
    expense_reports_router,
):
    app.include_router(router, prefix="/api/v1")
