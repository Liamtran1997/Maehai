"""Customer-facing order API. No login: an order is reached with its secret token (or number + phone to get the token)."""
from ninja import Router
from ninja.errors import HttpError

from maehai.core import ratelimit
from maehai.core.errors import ApiError
from maehai.coupons.services import CouponError

from . import messages as msg
from . import services
from .access import order_by_token
from .models import Order
from .schemas import LookupIn, OrderIn, OrderOut, TokenOut
from .serializers import order_out

router = Router(tags=["orders"])


def _load(number: str) -> Order:
    return Order.objects.select_related("shipping_method", "fulfillment_branch").prefetch_related("items__variant__product", "events", "payments__refunds", "payments__slips", "payments__receiving_account").get(number=number)


@router.post("", response={201: OrderOut})
def place_order(request, data: OrderIn):
    ip = ratelimit.client_ip(request)
    ratelimit.hit("order_try_ip", ip)
    phone = services.normalize_phone(data.phone)
    # Only orders that are placed count here: somebody who is told "sold out" ten times is a customer, not spam.
    ratelimit.blocked("order_create_ip", ip)
    ratelimit.blocked("order_create_phone", phone)
    if data.coupon_code.strip():
        ratelimit.blocked("coupon_fail_ip", ip)   # stops anyone from guessing codes through checkout
    try:
        order = _create(data)
    except CouponError:
        ratelimit.failed("coupon_fail_ip", ip)
        raise
    ratelimit.count("order_create_ip", ip)
    ratelimit.count("order_create_phone", phone)
    return 201, order_out(request, _load(order.number))


def _create(data):
    order = services.create_order(
        items=[(i.sku, i.quantity) for i in data.items], customer_name=data.customer_name, phone=data.phone,
        shipping_code=data.shipping_method, requested_date=data.requested_date,
        address=data.address.dict(), note=data.note, coupon_code=data.coupon_code, expected_goods_satang=data.expected_goods_satang,
        accepted_terms=data.accepted_terms, traffic_source=data.traffic_source, visitor_ref=data.visitor_ref,
    )
    return order


@router.post("/lookup", response=TokenOut)
def lookup(request, data: LookupIn):
    """Find an order by number + the phone used to place it. Same 404 for any mismatch, and guessing is throttled."""
    ip = ratelimit.client_ip(request)
    number = data.number.strip().upper()
    ratelimit.hit("lookup_ip", ip)
    ratelimit.blocked("lookup_fail_ip", ip)
    ratelimit.blocked("lookup_fail_order", number)
    try:
        phone = services.normalize_phone(data.phone)
        order = Order.objects.filter(number=number, phone=phone).first()
        if order is None:
            raise ApiError(404, msg.LOOKUP_FAILED)
    except HttpError:
        ratelimit.failed("lookup_fail_ip", ip)
        ratelimit.failed("lookup_fail_order", number)
        raise
    ratelimit.forgive("lookup_fail_order", number)
    return {"number": order.number, "token": order.public_token}


@router.post("/{number}/accept-terms", response=OrderOut)
def accept_terms(request, number: str, token: str):
    """For orders that staff placed: the customer agrees here, then the QR can be made."""
    return order_out(request, _load(services.accept_terms(order_by_token(request, number, token)).number))


# Declared after /lookup so the literal path wins over /{number}.
@router.get("/{number}", response=OrderOut)
def get_order(request, number: str, token: str):
    return order_out(request, order_by_token(request, number, token))
