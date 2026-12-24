from urllib.parse import quote

from django.conf import settings
from django.utils import timezone

from maehai.core.i18n import is_english, localized, tr
from maehai.notifications.texts import order_url
from maehai.payments.models import PaymentStatus

from .models import Order, OrderChannel, OrderEventKind, OrderStatus


def payment_out(request, p, *, include_qr: bool, staff: bool = False) -> dict | None:
    if p is None:
        return None
    live = p.status == PaymentStatus.PENDING and p.expires_at > timezone.now()
    return {
        "id": p.id, "status": p.status, "amount_satang": p.amount_satang, "expires_at": p.expires_at,
        "qr_payload": p.qr_payload if (include_qr and live) else None,
        # Slips show bank details: only staff get a link, and it goes through a login-protected endpoint, never /media.
        "slip_url": request.build_absolute_uri(f"/api/admin/payments/{p.id}/slip") if (staff and p.slip) else None,
        "reject_reason": tr(p.reject_reason),
    }


def line_link_url(o: Order) -> str:
    """Opens LINE with a prefilled message to the shop's OA. Sending it connects this order to the customer's LINE."""
    text = f"{o.number} รหัส {o.line_link_code}"
    return f"https://line.me/R/oaMessage/{settings.LINE_OA_ID}/?{quote(text)}"


def _event_detail(o: Order, e, *, staff: bool) -> str:
    """An order event in the reader's language. Events are stored in Thai, sometimes with a value after the text."""
    if not is_english():
        return e.detail
    if e.kind == OrderEventKind.STATUS:
        label, sep, rest = e.detail.partition(": ")
        return f"{tr(label)}{sep}{tr(rest)}"
    if e.kind in (OrderEventKind.FEE_QUOTED, OrderEventKind.REFUNDED):
        return " ".join(tr(word) for word in e.detail.split(" "))
    if e.kind == OrderEventKind.BRANCH:
        head, _, name = e.detail.partition(" ")
        b = o.fulfillment_branch
        return f"{tr(head)} {localized(b, 'name') if b and b.name == name and not staff else name}"
    return tr(e.detail)


def _item_out(i, *, staff: bool) -> dict:
    """The order keeps the Thai names the shop packs from. An English customer sees today's English names, if any."""
    name, size, promotion = i.product_name, i.variant_label, i.promotion_name
    if is_english() and not staff:
        if i.variant_id:
            name, size = i.variant.product.name_en or name, i.variant.label_en or size
        if i.promotion_id:
            promotion = i.promotion.name_en or promotion
    return {"sku": i.sku, "product_name": name, "variant_label": size, "unit_price_satang": i.unit_price_satang,
            "quantity": i.quantity, "list_price_satang": i.list_price_satang, "promotion_name": promotion,
            "line_total_satang": i.line_total_satang}


def _refund_out(refund, *, staff: bool, can_see_slips: bool) -> dict | None:
    """The customer learns how much and when. How it was sent is for the staff who handle money."""
    if refund is None:
        return None
    out = {"amount_satang": refund.amount_satang, "paid_on": refund.paid_on}
    if staff and can_see_slips:
        out |= {"method": refund.method, "method_label": tr(refund.get_method_display()), "reference": refund.reference,
                "note": refund.note, "recorded_by": refund.recorded_by}
    return out


def _shipping_out(m, *, staff: bool) -> dict:
    return {"code": m.code, "name": m.name if staff else localized(m, "name"), "kind": m.kind}


def order_out(request, o: Order, *, staff: bool = False, can_see_slips: bool = True) -> dict:
    payments = list(o.payments.all())
    latest = payments[0] if payments else None  # Payment.Meta.ordering is newest first
    if latest and latest.status == PaymentStatus.PENDING and latest.expires_at <= timezone.now():
        latest.status = PaymentStatus.EXPIRED  # display only; the row is refreshed on the next charge
    received = next((p for p in payments if p.status == PaymentStatus.CONFIRMED), None)
    refund = getattr(received, "refund", None)
    return {
        "number": o.number, "token": o.public_token, "status": o.status,
        "status_label": tr(OrderStatus(o.status).label), "customer_name": o.customer_name, "phone": o.phone,
        "shipping_method": _shipping_out(o.shipping_method, staff=staff), "requested_date": o.requested_date,
        "address_line": o.address_line, "subdistrict": o.subdistrict, "district": o.district,
        "province": o.province, "postal_code": o.postal_code, "note": o.note,
        "items": [_item_out(i, staff=staff) for i in o.items.all()],
        "subtotal_satang": o.subtotal_satang, "shipping_fee_satang": o.shipping_fee_satang,
        "discount_satang": sum(i.line_discount_satang for i in o.items.all()),
        "coupon_code": o.coupon_code, "coupon_discount_satang": o.coupon_discount_satang, "shipping_waived": o.shipping_waived,
        "vat_satang": o.vat_satang, "total_satang": o.total_satang, "tracking_ref": o.tracking_ref,
        "created_at": o.created_at,
        "events": [{"created_at": e.created_at, "kind": e.kind, "detail": _event_detail(o, e, staff=staff)} for e in o.events.all()],
        "payment": payment_out(request, latest, include_qr=not staff, staff=staff and can_see_slips),
        "fulfillment_branch": o.fulfillment_branch,
        "line_linked": bool(o.line_user_id),
        "line_link_url": None if o.line_user_id or not settings.LINE_OA_ID else line_link_url(o),
        "channel": o.channel, "channel_label": tr(OrderChannel(o.channel).label), "needs_terms": o.needs_terms,
        "created_by": o.created_by if staff else "", "customer_url": order_url(o) if staff else None,
        "refund": _refund_out(refund, staff=staff, can_see_slips=can_see_slips),
        "refund_due_satang": received.amount_satang if received and not refund and o.status == OrderStatus.CANCELLED else None,
    }
