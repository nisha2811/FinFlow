from datetime import datetime, timezone


def utcnow() -> datetime:
    """Naive UTC timestamp (matches the existing DateTime columns)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)
