"""Single Ninja API. Each domain app exposes a `router` that is mounted here."""
from django.conf import settings
from django.http import Http404
from ninja import NinjaAPI
from ninja.errors import AuthenticationError, HttpError, ValidationError

from maehai.core import health as background
from maehai.core import messages as common
from maehai.core import ratelimit
from maehai.core.errors import ApiError, Message
from maehai.core.ratelimit import RateLimited

api = NinjaAPI(title="Maehai API", version="0.1.0")


def _refuse(request, status: int, message: Message, **extra):
    return api.create_response(request, {**message.as_dict(), **extra}, status=status)


@api.exception_handler(RateLimited)
def on_rate_limited(request, exc: RateLimited):
    response = api.create_response(request, ratelimit.body(exc), status=429)
    response["Retry-After"] = str(exc.retry_after)
    return response


# Every refusal has the same shape, {"code", "detail", "params"}, whoever raises it (see core/errors.py).
@api.exception_handler(ApiError)
def on_api_error(request, exc: ApiError):
    return api.create_response(request, exc.body, status=exc.status_code)


@api.exception_handler(HttpError)
def on_http_error(request, exc: HttpError):
    """Raised by Ninja itself, such as a failed CSRF check."""
    return api.create_response(request, {**common.REQUEST_REFUSED.as_dict(), "detail": str(exc)}, status=exc.status_code)


@api.exception_handler(AuthenticationError)
def on_not_signed_in(request, exc: AuthenticationError):
    return _refuse(request, 401, common.UNAUTHORIZED)


@api.exception_handler(Http404)
def on_not_found(request, exc: Http404):
    return _refuse(request, 404, common.NOT_FOUND)


@api.exception_handler(ValidationError)
def on_invalid_input(request, exc: ValidationError):
    """The body does not match the schema. `errors` says which field, for developers."""
    return _refuse(request, 422, common.INVALID_INPUT, errors=exc.errors)


@api.get("/health", tags=["system"])
def health(request):
    """Docker's check, and how deploy/deploy.sh sees that the new version is the one that answers."""
    return {"status": "ok", "version": settings.APP_VERSION}


@api.get("/health/full", tags=["system"], response={200: dict, 503: dict})
def health_full(request):
    """For a monitor outside this server: 503 when something in the background stopped. Names the problem and nothing else."""
    found = [p.code for p in background.problems()]
    return api.create_response(request, {"status": "problem" if found else "ok", "problems": found}, status=503 if found else 200)


api.add_router("/auth/", "maehai.core.api.router")
api.add_router("/admin/", "maehai.core.staff_api.router")
api.add_router("/catalog/", "maehai.catalog.api.router")
api.add_router("/admin/catalog/", "maehai.catalog.admin_api.router")
api.add_router("/admin/", "maehai.coupons.admin_api.router")
api.add_router("/admin/", "maehai.cms.admin_api.router")
api.add_router("/shop/", "maehai.cms.api.router")
api.add_router("/shipping/", "maehai.shipping.api.router")
api.add_router("/admin/", "maehai.customers.api.router")
api.add_router("/admin/", "maehai.shipping.admin_api.router")
api.add_router("/coupons", "maehai.coupons.api.router")
api.add_router("/orders", "maehai.orders.api.router")
api.add_router("/payments/", "maehai.payments.api.router")
api.add_router("/admin/", "maehai.payments.admin_api.router")
api.add_router("/admin/", "maehai.notifications.admin_api.router")
api.add_router("/line/", "maehai.notifications.api.router")
api.add_router("/admin/inventory/", "maehai.inventory.api.router")
api.add_router("/admin/", "maehai.orders.admin_api.router")
api.add_router("/admin/reports/", "maehai.reports.api.router")
api.add_router("/analytics/", "maehai.analytics.api.router")
