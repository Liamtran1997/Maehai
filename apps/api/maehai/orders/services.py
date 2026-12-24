import re
import secrets
from collections import Counter
from datetime import date

from django.db import transaction
from django.utils import timezone
from ninja.errors import HttpError

from maehai.catalog.models import ProductVariant
from maehai.catalog.pricing import prices_for
from maehai.coupons import services as coupon_services
from maehai.core.i18n import tr
from maehai.core.money import vat_included
from maehai.inventory import services as stock
from maehai.notifications import events as notify
from maehai.shipping.models import ShippingMethod
from maehai.shipping.schedule import validate_fulfillment_date

from .models import TRANSITIONS, Order, OrderChannel, OrderEvent, OrderItem, OrderStatus

MAX_QTY_PER_LINE = 99
MAX_LINES = 40


def log(order: Order, kind: str, detail: str = "", actor: str = "customer") -> None:
    OrderEvent.objects.create(order=order, kind=kind, detail=detail, actor=actor)


def normalize_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw)
    if digits.startswith("66") and len(digits) in (11, 12):  # +66 812345678
        digits = "0" + digits[2:]
    if not re.fullmatch(r"0\d{8,9}", digits):
        raise HttpError(422, "เบอร์โทรศัพท์ไม่ถูกต้อง")
    return digits


def _validate_postal(code: str) -> str:
    if code and not re.fullmatch(r"\d{5}", code):
        raise HttpError(422, "เลขไปรษณีย์ต้องมี 5 หลัก")
    return code


_SOURCE = re.compile(r"^[a-z0-9_-]{1,40}$")
_VISITOR = re.compile(r"^[a-f0-9]{16,32}$")


@transaction.atomic
def create_order(*, items: list[tuple[str, int]], customer_name: str, phone: str, shipping_code: str,
                 requested_date: date, address: dict, note: str = "", coupon_code: str = "",
                 accepted_terms: bool = False, traffic_source: str = "", visitor_ref: str = "",
                 channel: str = OrderChannel.ONLINE, created_by: str = "") -> Order:
    """created_by: staff placing it for a customer. Same prices, stock and rules; the customer agrees to the terms later."""
    if not accepted_terms and not created_by:
        raise HttpError(422, "กรุณายอมรับนโยบายความเป็นส่วนตัวและเงื่อนไขการสั่งซื้อก่อน")
    if not items or len(items) > MAX_LINES:
        raise HttpError(422, "ตะกร้าว่างหรือมีรายการมากเกินไป")
    qty = Counter()
    for sku, q in items:
        if not 1 <= q <= MAX_QTY_PER_LINE:
            raise HttpError(422, tr("จำนวนต้องอยู่ระหว่าง 1 ถึง {max}", max=MAX_QTY_PER_LINE))
        qty[sku] += q
    if any(q > MAX_QTY_PER_LINE for q in qty.values()):
        raise HttpError(422, tr("จำนวนต้องอยู่ระหว่าง 1 ถึง {max}", max=MAX_QTY_PER_LINE))

    variants = {v.sku: v for v in ProductVariant.objects.select_related("product")
                .filter(sku__in=qty, is_active=True, product__is_active=True, product__category__is_active=True)}
    missing = sorted(set(qty) - set(variants))
    if missing:
        raise HttpError(422, tr("สินค้าบางรายการหมดหรือไม่มีในระบบ: {items}", items=", ".join(missing)))

    try:
        method = ShippingMethod.objects.get(code=shipping_code, is_active=True)
    except ShippingMethod.DoesNotExist:
        raise HttpError(422, "วิธีรับสินค้าไม่ถูกต้อง") from None

    err = validate_fulfillment_date(requested_date)
    if err:
        raise HttpError(422, err)

    address = {k: (address.get(k) or "").strip() for k in ("address_line", "subdistrict", "district", "province", "postal_code")}
    _validate_postal(address["postal_code"])
    if method.requires_address and not all(address[k] for k in ("address_line", "province", "postal_code")):
        raise HttpError(422, "กรุณากรอกที่อยู่จัดส่งให้ครบ")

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
    waived = bool(evaluation and evaluation.shipping_waived)
    quoted = method.fee_is_quoted and not waived          # free shipping: no fee to quote, straight to payment
    order = Order.objects.create(
        customer_name=customer_name.strip(), phone=phone, shipping_method=method,
        requested_date=requested_date, note=note.strip(), subtotal_satang=subtotal,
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
    log(order, "created", f"{len(qty)} รายการ ฿{subtotal / 100:,.2f}", actor=created_by or "customer")
    notify.order_created(order)
    return order


@transaction.atomic
def accept_terms(order: Order) -> Order:
    """The customer agrees on the order page of an order staff placed for them. Doing it twice changes nothing."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.needs_terms:
        order.terms_accepted_at = timezone.now()
        order.save(update_fields=["terms_accepted_at"])
        log(order, "terms", "ลูกค้ายอมรับเงื่อนไขแล้ว")
    return order


def change_status(order: Order, to: str, *, actor: str, detail: str = "", system: bool = False) -> Order:
    """The only place status changes. `system=True` lets internal flows make money transitions."""
    if to not in TRANSITIONS[order.status]:
        raise HttpError(409, tr("เปลี่ยนสถานะจาก {0} เป็น {1} ไม่ได้", tr(OrderStatus(order.status).label), tr(OrderStatus(to).label)))
    if not system and to in (OrderStatus.PAID, OrderStatus.WAITING_PAYMENT):
        raise HttpError(409, "สถานะนี้เปลี่ยนผ่านการแจ้งค่าส่งหรือการยืนยันชำระเงินเท่านั้น")
    order.status = to
    order.save(update_fields=["status", "updated_at"])
    log(order, "status", OrderStatus(to).label + (f": {detail}" if detail else ""), actor=actor)
    return order


@transaction.atomic
def quote_fee(order: Order, fee_satang: int, actor: str) -> Order:
    """Staff set the shipping fee. Moves the order to waiting_payment and voids any unpaid QR (the amount changed)."""
    from maehai.payments.models import PaymentStatus

    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status not in (OrderStatus.PENDING_QUOTE, OrderStatus.WAITING_PAYMENT):
        raise HttpError(409, "แก้ค่าจัดส่งไม่ได้แล้ว")
    if order.shipping_waived:
        raise HttpError(409, "คำสั่งซื้อนี้ใช้โค้ดส่งฟรี จึงไม่มีค่าจัดส่งให้แจ้ง")
    if order.payments.filter(status=PaymentStatus.SLIP_SUBMITTED).exists():
        raise HttpError(409, "ลูกค้าแนบสลิปแล้ว ตรวจสลิปก่อนจึงจะแก้ค่าจัดส่งได้")
    order.payments.filter(status=PaymentStatus.PENDING).update(status=PaymentStatus.EXPIRED)
    order.shipping_fee_satang = fee_satang
    order.vat_satang = vat_included(order.goods_total_satang + fee_satang)
    was = order.status
    order.status = OrderStatus.WAITING_PAYMENT
    order.save(update_fields=["shipping_fee_satang", "vat_satang", "status", "updated_at"])
    log(order, "fee_quoted", f"ค่าจัดส่ง ฿{fee_satang / 100:,.2f}" + ("" if was == OrderStatus.PENDING_QUOTE else " (แก้ไข)"), actor=actor)
    notify.fee_quoted(order)
    return order


@transaction.atomic
def staff_set_status(order: Order, to: str, actor: str, tracking_ref: str = "") -> Order:
    order = Order.objects.select_for_update().get(pk=order.pk)
    if tracking_ref:
        order.tracking_ref = tracking_ref.strip()[:60]
        order.save(update_fields=["tracking_ref"])
    change_status(order, to, actor=actor, detail=tracking_ref)
    if to == OrderStatus.CANCELLED:
        from maehai.payments.models import PaymentStatus
        order.payments.filter(status=PaymentStatus.PENDING).update(status=PaymentStatus.EXPIRED)
        stock.release_for_order(order)
        coupon_services.release_for_order(order)
        notify.cancelled(order)
    elif to in (OrderStatus.SHIPPED, OrderStatus.DONE):
        stock.commit_for_order(order, actor)   # no-op if already committed when it shipped
        if to == OrderStatus.SHIPPED:
            notify.shipped(order)
    return order


def find_by_token(number: str, token: str) -> Order:
    order = Order.objects.select_related("shipping_method").prefetch_related("items", "events", "payments__refund").filter(number=number).first()
    # Constant-ish response: same 404 for unknown number and wrong token.
    if order is None or not secrets.compare_digest(order.public_token, token):
        raise HttpError(404, "ไม่พบคำสั่งซื้อ")
    return order


