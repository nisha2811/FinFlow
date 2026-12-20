"""Application settings.

Every credential and environment-specific value is read from the environment
(or the local ``.env`` file). Nothing sensitive is hard-coded here: when a
secret is missing the application either generates an ephemeral value
(development only) or refuses to start (production).
"""
import logging
import secrets
from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("expense_management")

_PLACEHOLDER_SECRETS = {
    "",
    "change-me-in-production",
    "replace-with-a-long-random-secret",
    "changeme",
    "secret",
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- Runtime -----------------------------------------------------------
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    DATABASE_URL: str = "sqlite:///./expense_management.db"
    DATABASE_URL_UNPOOLED: str = ""
    AUTO_CREATE_TABLES: bool = True
    BREVO_API_KEY: str = ""

    # --- Auth --------------------------------------------------------------
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    RESET_TOKEN_EXPIRE_MINUTES: int = 15
    EMAIL_VERIFICATION_TOKEN_EXPIRE_HOURS: int = 24
    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 15
    ALLOW_MANAGER_SELF_REGISTRATION: bool = True

    # --- Mail (optional) ---------------------------------------------------
    MAIL_USERNAME: str = ""
    MAIL_PASSWORD: str = ""
    MAIL_FROM: str = ""
    MAIL_PORT: int = 587
    MAIL_SERVER: str = "smtp.gmail.com"
    MAIL_FROM_NAME: str = "FinFlow"
    MAIL_STARTTLS: bool = True
    MAIL_SSL_TLS: bool = False

    # --- Web ---------------------------------------------------------------
    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    RATE_LIMIT_PER_MINUTE: int = 240
    AUTH_RATE_LIMIT_PER_MINUTE: int = 20

    # --- Single administrator bootstrap -----------------------------------
    ADMIN_NAME: str = "FinFlow Administrator"
    ADMIN_EMAIL: str = ""
    ADMIN_PASSWORD: str = ""
    AUTO_SEED_ADMIN: bool = True
    # Keep the stored administrator in sync with ADMIN_* on every start-up.
    ADMIN_SYNC_ON_STARTUP: bool = True

    # --- Background jobs ---------------------------------------------------
    BACKGROUND_JOBS_ENABLED: bool = True

    # --- Receipts ----------------------------------------------------------
    UPLOAD_DIR: str = "uploads/receipts"
    MAX_RECEIPT_SIZE_MB: int = 10

    @model_validator(mode="after")
    def _finalise(self) -> "Settings":
        self.ENVIRONMENT = (self.ENVIRONMENT or "development").strip().lower()
        if self.SECRET_KEY.strip().lower() in _PLACEHOLDER_SECRETS:
            if self.is_production_like:
                raise ValueError(
                    "SECRET_KEY must be set to a long random value in production "
                    "(generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\")"
                )
            # Development convenience: an ephemeral key. Tokens are invalidated
            # on every restart, which is acceptable locally.
            self.SECRET_KEY = secrets.token_urlsafe(48)
            logger.warning(
                "SECRET_KEY is not set - using an ephemeral key. Add SECRET_KEY to .env "
                "so sessions survive restarts."
            )
        if self.is_production_like and len(self.SECRET_KEY) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters in production")
        return self

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_production_like(self) -> bool:
        return self.ENVIRONMENT == "production"

    @property
    def mail_enabled(self) -> bool:
        """True when Brevo's HTTPS transactional-email API is configured."""
        return bool(self.BREVO_API_KEY.strip() and self.MAIL_FROM.strip())

    @property
    def max_receipt_bytes(self) -> int:
        return self.MAX_RECEIPT_SIZE_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
