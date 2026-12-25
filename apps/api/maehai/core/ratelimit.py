"""Fixed-window rate limits on the Django cache.

Three kinds:
  everything          middleware: a generous ceiling for each address on the whole API
  hit(...)            counts every request and blocks once over the limit (abuse of an endpoint)
  blocked / count     counts only what matters and blocks once too much piles up: failures (guessing codes, passwords,
                      phones), or orders that were really placed

What applies where, and why these numbers: docs/specs/operations.md, part 7.

Counters are one atomic cache increment, so they are safe across threads and, with Redis, across workers.
"""
import hashlib
import ipaddress
import logging
import time

from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse

from . import messages as msg

log = logging.getLogger(__name__)
STAYS_SHUT = {"login_fail_ip", "login_fail_user", "account_password_user", "account_switch"}


class RateLimited(Exception):
    def __init__(self, retry_after: int):
        super().__init__("rate limited")
        self.retry_after = max(1, int(retry_after))


def _now() -> float:  # replaced in tests
    return time.time()


def client_ip(request) -> str:
    """The caller's address. X-Forwarded-For is only believed for the number of proxies we run, counted from the right,
    because a client can put anything it likes at the left end of that header."""
    n = settings.TRUSTED_PROXY_COUNT
    if n > 0:
        parts = [p.strip() for p in request.META.get("HTTP_X_FORWARDED_FOR", "").split(",") if p.strip()]
        if len(parts) >= n:
            return parts[-n]
    return request.META.get("REMOTE_ADDR", "unknown")


def _who(ident: str) -> str:
    """One IPv6 customer owns a whole /64, billions of addresses: changing address inside it must not start a new count."""
    try:
        ip = ipaddress.ip_address(ident)
    except ValueError:
        return ident                                        # a username, an order number, a phone
    if ip.version == 4:
        return ident
    return str(ip.ipv4_mapped or ipaddress.ip_network((ip, 64), strict=False))


def _key(policy: str, ident: str, window: int) -> tuple[str, int]:
    bucket = int(_now() // window)
    digest = hashlib.sha256(_who(str(ident)).encode()).hexdigest()[:24]  # keeps odd characters (Thai usernames) out of cache keys
    return f"rl:{policy}:{digest}:{bucket}", window - int(_now() % window)


def _policy(name: str) -> tuple[int, int]:
    return settings.RATE_LIMITS[name]


def _cache(policy: str, work, otherwise: int) -> int:
    """The counters live in Redis. Without it the shop goes on selling, unlimited, while core/health.py warns; only what guards
    the accounts of staff stays shut."""
    try:
        return work()
    except Exception:
        log.exception("rate limits cannot be counted (%s)", policy)
        if policy in STAYS_SHUT:
            raise RateLimited(60) from None
        return otherwise


def _add(policy: str, ident: str) -> tuple[int, int]:
    _, window = _policy(policy)
    key, remaining = _key(policy, ident, window)

    def work():
        cache.add(key, 0, timeout=window)
        return cache.incr(key)

    return _cache(policy, work, 0), remaining


def _refuse(policy: str, ident: str, remaining: int, *, first: bool) -> None:
    if first:                                               # once, or a flood of requests becomes a flood of log lines
        log.warning("rate limit %s reached by %s", policy, _who(str(ident)) if policy.endswith("_ip") else "(not an address)")
    raise RateLimited(remaining)


def hit(policy: str, ident: str) -> None:
    """Count one request. Raises RateLimited once the policy's limit is exceeded."""
    if not settings.RATE_LIMIT_ENABLED:
        return
    limit = _policy(policy)[0]
    n, remaining = _add(policy, ident)
    if n > limit:
        _refuse(policy, ident, remaining, first=n == limit + 1)


def blocked(policy: str, ident: str) -> None:
    """Raise if this identity has already used up what `count` or `failed` counted. Does not count anything."""
    if not settings.RATE_LIMIT_ENABLED:
        return
    limit, window = _policy(policy)
    key, remaining = _key(policy, ident, window)
    if _cache(policy, lambda: cache.get(key) or 0, 0) >= limit:
        _refuse(policy, ident, remaining, first=False)


def count(policy: str, ident: str) -> None:
    """Count something that happened, for `blocked` to look at: an order that was placed, a password that was wrong."""
    if settings.RATE_LIMIT_ENABLED:
        _add(policy, ident)


failed = count


def forgive(policy: str, ident: str) -> None:
    """Forget failures after a success, so a customer who finally types the right phone is not left locked."""
    _, window = _policy(policy)
    _cache(policy, lambda: cache.delete(_key(policy, ident, window)[0]), 0)


def counting() -> bool:
    """Whether the counters can be reached at all, for core/health.py."""
    try:
        cache.get("rl:counting")
        return True
    except Exception:
        return False


def body(e: RateLimited) -> dict:
    return {**msg.TOO_MANY_REQUESTS(minutes=-(-e.retry_after // 60)).as_dict(), "retry_after": e.retry_after}


# Called by LINE and the payment service, always from the same few addresses. A signature stops everybody else there.
MACHINES = ("/api/line/webhook", "/api/payments/webhooks/")


def everything(get_response):
    """Middleware: the most one address may ask of the whole API, whatever it asks for. The endpoints that cost more, or can be
    abused, have their own, lower limits on top."""
    def middleware(request):
        # The shop's own server builds pages for all visitors and asks directly, not through the proxy: it carries no address
        # of a visitor. Its visitors are limited by the shop (apps/shop/src/lib/page-limit.ts).
        ours = settings.TRUSTED_PROXY_COUNT > 0 and not request.META.get("HTTP_X_FORWARDED_FOR")
        if not ours and request.method != "OPTIONS" and not request.path.startswith(MACHINES):
            try:
                hit("api_ip", client_ip(request))
            except RateLimited as e:
                return JsonResponse(body(e), status=429, headers={"Retry-After": str(e.retry_after)})
        return get_response(request)
    return middleware
