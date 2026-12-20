"""Per-request context (client IP, request id) available to services."""
from contextvars import ContextVar

client_ip_var: ContextVar[str | None] = ContextVar("client_ip", default=None)
request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)
