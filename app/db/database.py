import logging

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

logger = logging.getLogger("expense_management")


def _create_engine(database_url: str):
    if database_url.startswith("sqlite"):
        return create_engine(
            database_url,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )
    return create_engine(database_url, pool_pre_ping=True, pool_size=10, max_overflow=20)


engine = _create_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# Import models after Base exists so metadata includes every table.
from app.models.audit_log import AuditLog  # noqa: E402,F401
from app.models.expense import Expense  # noqa: E402,F401
from app.models.misc import AppSetting, Budget, EmailOutbox, ExpenseComment, ExpenseReport, Policy  # noqa: E402,F401
from app.models.notification import Notification  # noqa: E402,F401
from app.models.user import User  # noqa: E402,F401


def ensure_local_schema() -> None:
    """Create missing tables/columns for local SQLite databases.

    Production databases are managed exclusively through Alembic. This helper
    lets an older local ``expense_management.db`` pick up new columns without
    a manual migration.
    """
    if not settings.AUTO_CREATE_TABLES or not settings.DATABASE_URL.startswith("sqlite"):
        return

    Base.metadata.create_all(bind=engine)
    inspector = inspect(engine)
    for table in Base.metadata.sorted_tables:
        existing = {c["name"] for c in inspector.get_columns(table.name)}
        for column in table.columns:
            if column.name in existing:
                continue
            ddl = f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {column.type.compile(engine.dialect)}'
            if column.server_default is not None:
                arg = column.server_default.arg
                default_sql = str(arg.compile(dialect=engine.dialect)) if hasattr(arg, "compile") else repr(str(arg))
                ddl += f" DEFAULT {default_sql}"
                if not column.nullable:
                    ddl += " NOT NULL"
            with engine.begin() as connection:
                connection.execute(text(ddl))
            logger.info("Added column %s.%s to local database", table.name, column.name)


ensure_local_schema()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
