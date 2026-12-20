"""Small in-process sliding-window rate limiter (ASGI middleware).

Suitable for a single process. For several instances, back it with Redis or
enforce limits at the gateway.
"""
import json
from collections import defaultdict, deque
from threading import Lock
from time import monotonic

AUTH_PATH_PREFIXES = (
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/reset-password",
)


class RateLimitMiddleware:
    def __init__(self, app, limit: int = 240, auth_limit: int = 20, window_seconds: int = 60):
        self.app = app
        self.limit = limit
        self.auth_limit = auth_limit
        self.window = window_seconds
        self._hits: dict[tuple[str, str], deque] = defaultdict(deque)
        self._lock = Lock()
        self._last_sweep = monotonic()

    def _sweep(self, now: float) -> None:
        if now - self._last_sweep < self.window:
            return
        self._last_sweep = now
        for key in [k for k, v in self._hits.items() if not v or now - v[-1] >= self.window]:
            del self._hits[key]

    def _check(self, client: str, bucket: str, limit: int) -> int | None:
        """Return retry-after seconds if the limit is exceeded, otherwise None."""
        now = monotonic()
        with self._lock:
            self._sweep(now)
            hits = self._hits[(client, bucket)]
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= limit:
                return max(1, int(self.window - (now - hits[0])))
            hits.append(now)
        return None

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope.get("method") == "OPTIONS":
            await self.app(scope, receive, send)
            return

        client = (scope.get("client") or ("unknown", 0))[0]
        path = scope.get("path", "")
        is_auth = path.startswith(AUTH_PATH_PREFIXES) and scope.get("method") == "POST"
        retry_after = self._check(client, "auth" if is_auth else "api", self.auth_limit if is_auth else self.limit)

        if retry_after is not None:
            body = json.dumps({"detail": "Too many requests. Please slow down and try again shortly."}).encode()
            await send({
                "type": "http.response.start",
                "status": 429,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode()),
                    (b"retry-after", str(retry_after).encode()),
                ],
            })
            await send({"type": "http.response.body", "body": body})
            return

        await self.app(scope, receive, send)
