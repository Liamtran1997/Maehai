import re
import secrets
from collections import Counter
from datetime import date, datetime, timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from maehai.catalog.models import ProductVariant
from maehai.catalog.pricing import prices_for
from maehai.core import messages as common
from maehai.core.errors import ApiError
from maehai.core.money import vat_included
from maehai.coupons import services as coupon_services
from maehai.inventory import services as stock
from maehai.notifications import events as notify
from maehai.shipping import areas
from maehai.shipping import messages as shipping_msg
from maehai.shipping.models import ShippingMethod
from maehai.shipping.schedule import is_closed, validate_fulfillment_date

from . import messages as msg
from .models import (
    STILL_HERE_STATUSES,
    TRANSITIONS,
    Order,
    OrderChannel,
    OrderEvent,
    OrderEventKind,
    OrderItem,
    OrderStatus,
)

MAX_QTY_PER_LINE = 99
MAX_LINES = 40
# The customer can only pay (again) from these moments on, so the time to pay starts over.
RESTARTS_THE_CLOCK = (OrderEventKind.FEE_QUOTED, OrderEventKind.PAYMENT_REJECTED, OrderEventKind.PAYMENT_SHORT)


def log(order: Order, kind: str, detail: str = "", actor: str = "customer", **data) -> None:
    """detail is only for text a person typed. Everything else goes in data, so it can be shown in any language."""
    OrderEvent.objects.create(order=order, kind=kind, detail=detail, data=data, actor=actor)


def normalize_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw)
    if digits.startswith("66") and len(digits) in (11, 12):  # +66 812345678
        digits = "0" + digits[2:]
    if not re.fullmatch(r"0\d{8,9}", digits):
        raise ApiError(422, msg.BAD_PHONE)
    return digits


def _validate_postal(code: str) -> str:
    if code and not re.fullmatch(r"\d{5}", code):
        raise ApiError(422, msg.BAD_POSTAL_CODE)
    return code


_SOURCE = re.compile(r"^[a-z0-9_-]{1,40}$")
_VISITOR = re.compile(r"^[a-f0-9]{16,32}$")


@transaction.atomic
def create_order(*, items: list[tuple[str, int]], customer_name: str, phone: str, shipping_code: str,
                 requested_date: date, address: dict, note: str = "", coupon_code: str = "",
                 accepted_terms: bool = False, traffic_source: str = "", visitor_ref: str = "",
                 channel: str = OrderChannel.ONLINE, created_by: str = "", expected_goods_satang: int | None = None) -> Order:
    """expected_goods_satang: what the customer saw for the goods after any code. A cart can be days old, so the order is
    refused rather than quietly placed at another price.
    created_by: staff placing it for a customer. Same prices, stock and rules; the customer agrees to the terms later."""
    if not accepted_terms and not created_by:
        raise ApiError(422, common.TERMS_REQUIRED)
    if not items or len(items) > MAX_LINES:
        raise ApiError(422, common.BAD_CART)
    qty = Counter()
    for sku, q in items:
        if not 1 <= q <= MAX_QTY_PER_LINE:
            raise ApiError(422, common.ITEM_QUANTITY_RANGE(max=MAX_QTY_PER_LINE))
        qty[sku] += q
    if any(q > MAX_QTY_PER_LINE for q in qty.values()):
        raise ApiError(422, common.ITEM_QUANTITY_RANGE(max=MAX_QTY_PER_LINE))

    variants = {v.sku: v for v in ProductVariant.objects.select_related("product")
                .filter(sku__in=qty, is_active=True, product__is_active=True, product__category__is_active=True)}
    missing = sorted(set(qty) - set(variants))
    if missing:
        raise ApiError(422, common.ITEMS_UNAVAILABLE(skus=missing))

    try:
        method = ShippingMethod.objects.get(code=shipping_code, is_active=True)
    except ShippingMethod.DoesNotExist:
        raise ApiError(422, common.BAD_SHIPPING_METHOD) from None

    err = validate_fulfillment_date(requested_date)
    if err:
        raise ApiError(422, err)

    typed = bool(address.get("unlisted"))
    unlisted = False
    address = {k: (address.get(k) or "").strip() for k in ("address_line", "subdistrict", "district", "province", "postal_code")}
    _validate_postal(address["postal_code"])
    if method.requires_address:
        if not all(address.values()):
            raise ApiError(422, msg.ADDRESS_INCOMPLETE)
        unlisted = not areas.exists(address["province"], address["district"], address["subdistrict"])
        if unlisted and not typed:         # the list may be behind: whoever says so can still order
            raise ApiError(422, msg.ADDRESS_UNKNOWN)

    prices = prices_for(variants.values())          # promotions applied here, server-side, at the moment of ordering
    subtotal = sum(prices[variants[s].id].satang * q for s, q in qty.items())
    phone = normalize_phone(phone)
    evaluation = None
    if coupon_code.strip():
        lines = [coupon_services.Line(sku=s, quantity=q, unit_satang=prices[variants[s].id].satang,
                                      promoted=prices[variants[s].id].discounted) for s, q in qty.items()]
        evaluation = coupon_services.evaluate(coupon_code, lines, phone=phone, lock=True,   # re-checked now, under a lock
                                              shipping_applies=method.fee_is_quoted)
    coupon_off = evaluation.discount_satang if evaluation else 0
    goods_total = subtotal - coupon_off
    if expected_goods_satang is not None and expected_goods_satang != goods_total:
        raise ApiError(409, msg.PRICE_CHANGED(was_satang=expected_goods_satang, now_satang=goods_total))
    waived = bool(evaluation and evaluation.shipping_waived)
    quoted = method.fee_is_quoted and not waived          # free shipping: no fee to quote, straight to payment
    order = Order.objects.create(
        customer_name=customer_name.strip(), phone=phone, shipping_method=method,
        requested_date=requested_date, note=note.strip(), address_unlisted=unlisted, subtotal_satang=subtotal,
        coupon_code=evaluation.coupon.code if evaluation else "", coupon_discount_satang=coupon_off,
        terms_accepted_at=timezone.now() if accepted_terms else None, channel=channel, created_by=created_by,
        traffic_source=traffic_source.strip().lower() if _SOURCE.match(traffic_source.strip().lower()) else "",
        visitor_ref=visitor_ref if _VISITOR.match(visitor_ref) else "",
        shipping_fee_satang=None if quoted else 0, shipping_waived=waived,
        vat_satang=0 if quoted else vat_included(goods_total),
        status=OrderStatus.PENDING_QUOTE if quoted else OrderStatus.WAITING_PAYMENT,
        **address,
    )
    OrderItem.objects.bulk_create([
        OrderItem(order=order, variant=variants[s], product_name=variants[s].product.name,
                  variant_label=variants[s].label, sku=s, quantity=q,
                  unit_price_satang=prices[variants[s].id].satang,
                  list_price_satang=prices[variants[s].id].list_satang,
                  promotion_name=prices[variants[s].id].promotion.name if prices[variants[s].id].discounted else "",
                  promotion=prices[variants[s].id].promotion if prices[variants[s].id].discounted else None)
        for s, q in qty.items()
    ])
    if evaluation:
        coupon_services.redeem(evaluation.coupon, order, phone, coupon_off)
    order.fulfillment_branch = stock.reserve_for_order(order, [(variants[s], q) for s, q in qty.items()], method)
    order.save(update_fields=["fulfillment_branch"])
    log(order, OrderEventKind.CREATED, actor=created_by or "customer", lines=len(qty), subtotal_satang=subtotal)
    notify.order_created(order)
    return order


def held_until(order: Order) -> datetime | None:
    """When an unpaid order is cancelled and its stock goes back on sale (expire_unpaid_orders does it). None when nothing
    is running out: not waiting for money, or a slip is waiting for the shop."""
    from maehai.payments.models import PaymentStatus

    if order.status != OrderStatus.WAITING_PAYMENT or any(p.status == PaymentStatus.SLIP_SUBMITTED for p in order.payments.all()):
        return None
    start = max([order.created_at, *(e.created_at for e in order.events.all() if e.kind in RESTARTS_THE_CLOCK)])
    minutes = settings.STAFF_ORDER_EXPIRY_HOURS * 60 if order.created_by else settings.ORDER_UNPAID_EXPIRY_MINUTES
    return start + timedelta(minutes=minutes)


@transaction.atomic
def accept_terms(order: Order) -> Order:
    """The customer agrees on the order page of an order staff placed for them. Doing it twice changes nothing."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.needs_terms:
        order.terms_accepted_at = timezone.now()
        order.save(update_fields=["terms_accepted_at"])
        log(order, OrderEventKind.TERMS)
    return order


def change_status(order: Order, to: str, *, actor: str, detail: str = "", system: bool = False, **why) -> Order:
    """The only place status changes. `system=True` lets internal flows make money transitions."""
    if to not in TRANSITIONS[order.status]:
        raise ApiError(409, msg.BAD_STATUS_MOVE(from_status=order.status, to_status=to))
    if not system and to in (OrderStatus.PAID, OrderStatus.WAITING_PAYMENT):
        raise ApiError(409, msg.MONEY_STATUS)
    order.status = to
    order.save(update_fields=["status", "updated_at"])
    log(order, OrderEventKind.STATUS, detail, actor=actor, to=to, **why)
    return order


@transaction.atomic
def quote_fee(order: Order, fee_satang: int, actor: str) -> Order:
    """Staff set the shipping fee. Moves the order to waiting_payment and voids any unpaid QR (the amount changed)."""
    from maehai.payments.models import PaymentStatus

    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status not in (OrderStatus.PENDING_QUOTE, OrderStatus.WAITING_PAYMENT):
        raise ApiError(409, msg.FEE_LOCKED)
    if order.shipping_waived:
        raise ApiError(409, msg.FEE_WAIVED)
    if order.payments.filter(status__in=[PaymentStatus.SLIP_SUBMITTED, PaymentStatus.SHORT]).exists():
        raise ApiError(409, msg.CHECK_SLIP_FIRST)
    order.payments.filter(status=PaymentStatus.PENDING).update(status=PaymentStatus.EXPIRED)
    order.shipping_fee_satang = fee_satang
    order.vat_satang = vat_included(order.goods_total_satang + fee_satang)
    was = order.status
    order.status = OrderStatus.WAITING_PAYMENT
    order.save(update_fields=["shipping_fee_satang", "vat_satang", "status", "updated_at"])
    log(order, OrderEventKind.FEE_QUOTED, actor=actor, amount_satang=fee_satang, changed=was != OrderStatus.PENDING_QUOTE)
    notify.fee_quoted(order)
    return order


@transaction.atomic
def change_date(order: Order, day: date, actor: str) -> Order:
    """Staff agreed another day with the customer. The 13:00 cut-off is for customers; staff may even choose today."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status not in STILL_HERE_STATUSES:
        raise ApiError(409, msg.ORDER_CLOSED)
    if day == order.requested_date:
        return order
    if day < timezone.localdate():
        raise ApiError(422, msg.DATE_PAST)
    if is_closed(day):
        raise ApiError(422, shipping_msg.SHOP_CLOSED_THAT_DAY)
    was, order.requested_date = order.requested_date, day
    order.save(update_fields=["requested_date", "updated_at"])
    log(order, OrderEventKind.DATE, actor=actor, from_date=was.isoformat(), to_date=day.isoformat())
    notify.date_changed(order, was)
    return order


@transaction.atomic
def staff_set_status(order: Order, to: str, actor: str, tracking_ref: str = "", only_unpaid: bool = False, **why) -> Order:
    """only_unpaid: refuse if money came in since the caller looked. why: facts for the order's history, such as reason=EndReason.UNPAID."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if only_unpaid and order.status != OrderStatus.WAITING_PAYMENT:
        raise ApiError(409, msg.BAD_STATUS_MOVE(from_status=order.status, to_status=to))
    if to == OrderStatus.SHIPPED and order.shipping_method.kind == ShippingMethod.Kind.PICKUP:
        raise ApiError(409, msg.PICKUP_NOT_SHIPPED)
    if to == OrderStatus.READY and order.shipping_method.kind != ShippingMethod.Kind.PICKUP:
        raise ApiError(409, msg.ONLY_PICKUP_IS_READY)
    if to == OrderStatus.CANCELLED:
        from maehai.payments.models import PaymentStatus
        # Closing the open QR first: a slip sent at this very moment is then either refused or seen by the check below.
        order.payments.filter(status=PaymentStatus.PENDING).update(status=PaymentStatus.EXPIRED)
        if order.payments.filter(status=PaymentStatus.SLIP_SUBMITTED).exists():
            # The money may have arrived. Cancelling now would hide it from both the slips to check and the refunds due.
            raise ApiError(409, msg.CHECK_SLIP_BEFORE_CANCEL)
    if tracking_ref:
        order.tracking_ref = tracking_ref.strip()[:60]
        order.save(update_fields=["tracking_ref"])
    change_status(order, to, actor=actor, detail=tracking_ref, **why)
    if to == OrderStatus.CANCELLED:
        stock.release_for_order(order)
        coupon_services.release_for_order(order)
        notify.cancelled(order)
    elif to == OrderStatus.READY:
        notify.ready(order)                   # still at the shop: the stock stays set aside until it is handed over
    elif to in (OrderStatus.SHIPPED, OrderStatus.DONE):
        stock.commit_for_order(order, actor)   # no-op if already committed when it shipped
        if to == OrderStatus.SHIPPED:
            notify.shipped(order)
    return order


def find_by_token(number: str, token: str) -> Order:
    order = Order.objects.select_related("shipping_method").prefetch_related("items__variant__product", "events", "payments__refunds", "payments__slips", "payments__receiving_account").filter(number=number).first()
    # Constant-ish response: same 404 for unknown number and wrong token.
    if order is None or not secrets.compare_digest(order.public_token, token):
        raise ApiError(404, msg.ORDER_NOT_FOUND)
    return order


