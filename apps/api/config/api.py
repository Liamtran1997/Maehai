"""Single Ninja API. Each domain app exposes a `router` that is mounted here."""
from ninja import NinjaAPI
from ninja.errors import HttpError

from maehai.core import messages as common
from maehai.core.i18n import tr
from maehai.core.ratelimit import RateLimited

api = NinjaAPI(title="Maehai API", version="0.1.0")


@api.exception_handler(RateLimited)
def on_rate_limited(request, exc: RateLimited):
    response = api.create_response(request, {"detail": tr(common.TOO_MANY_REQUESTS), "retry_after": exc.retry_after}, status=429)
    response["Retry-After"] = str(exc.retry_after)
    return response


@api.exception_handler(HttpError)
def on_http_error(request, exc: HttpError):
    """Every plain error message is translated here, so the code that raises it only knows the Thai text.
    Messages with values in them are built with tr() where they are raised."""
    return api.create_response(request, {"detail": tr(str(exc))}, status=exc.status_code)


@api.get("/health", tags=["system"])
def health(request):
    return {"status": "ok"}


api.add_router("/auth/", "maehai.core.api.router")
api.add_router("/admin/", "maehai.core.staff_api.router")
api.add_router("/catalog/", "maehai.catalog.api.router")
api.add_router("/admin/catalog/", "maehai.catalog.admin_api.router")
api.add_router("/admin/", "maehai.coupons.admin_api.router")
api.add_router("/admin/", "maehai.cms.admin_api.router")
api.add_router("/shop/", "maehai.cms.api.router")
api.add_router("/shipping/", "maehai.shipping.api.router")
api.add_router("/coupons", "maehai.coupons.api.router")
api.add_router("/orders", "maehai.orders.api.router")
api.add_router("/payments/", "maehai.payments.api.router")
api.add_router("/line/", "maehai.notifications.api.router")
api.add_router("/admin/inventory/", "maehai.inventory.api.router")
api.add_router("/admin/", "maehai.orders.admin_api.router")
api.add_router("/admin/reports/", "maehai.reports.api.router")
api.add_router("/analytics/", "maehai.analytics.api.router")
