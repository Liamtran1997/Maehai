
from django.conf import settings
from django.utils import timezone

from maehai.core.i18n import is_english, localized
from maehai.notifications.texts import line_link_url, order_url, receipt_url
from maehai.payments.models import PaymentStatus, RefundReason
from maehai.payments.services import awaiting_refund, main_payment, methods_for, used_by

from .models import Order, OrderEventKind, OrderStatus
from .services import held_until


def _account_out(a) -> dict | None:
    return None if a is None else {"bank": a.bank, "last4": a.last4, "account_name": a.account_name, "status": a.status}


def payment_out(request, p, *, include_qr: bool, staff: bool = False) -> dict | None:
    if p is None:
        return None
    live = p.status == PaymentStatus.SHORT or (p.status == PaymentStatus.PENDING and p.expires_at > timezone.now())
    out = {
        "id": p.id, "status": p.status, "amount_satang": p.amount_satang, "received_satang": p.received_satang, "expires_at": p.expires_at,
        "qr_payload": (p.qr_payload or None) if (include_qr and live) else None, "account": _account_out(p.receiving_account),
        "slip_url": None, "reject_reason": p.reject_reason, "method": p.method, "is_test": p.is_test, "failure": p.failure,
        "pay_url": (p.pay_url or None) if (include_qr and live) else None,
    }
    if staff:
        out |= {"provider_ref": p.provider_ref, "fee_satang": p.fee_satang}
    if staff and (slip := p.last_slip):
        # Slips show bank details: only staff get a link, and it goes through a login-protected endpoint, never /media.
        url = lambda path: request.build_absolute_uri(f"/api/admin/{path}")
        out |= {"slip_url": url(f"payments/{p.id}/slip"), "slip_used_by": None if slip.used else used_by(slip),
                "earlier_slip_urls": [url(f"payment-slips/{s.id}") for s in p.slips.all() if s.image and s.pk != slip.pk]}
    return out


def _event_out(o: Order, e, *, staff: bool) -> dict:
    data = e.data
    b = o.fulfillment_branch
    if e.kind == OrderEventKind.BRANCH and not staff and b and b.code == data.get("branch"):
        data = {**data, "name": localized(b, "name")}
    return {"created_at": e.created_at, "kind": e.kind, "detail": e.detail, "data": data}


def _item_out(i, *, staff: bool) -> dict:
    """The order keeps the Thai names the shop packs from. An English customer sees today's English names, if any."""
    name, size, promotion = i.product_name, i.variant_label, i.promotion_name
    if is_english() and not staff:
        if i.variant_id:
            name, size = i.variant.product.name_en or name, i.variant.label_en or size
        if i.promotion_id:
            promotion = i.promotion.name_en or promotion
    return {"sku": i.sku, "slug": i.variant.product.slug, "product_name": name, "variant_label": size, "unit_price_satang": i.unit_price_satang,
            "quantity": i.quantity, "list_price_satang": i.list_price_satang, "promotion_name": promotion,
            "line_total_satang": i.line_total_satang}


def _refund_out(refund, *, staff: bool, can_see_slips: bool) -> dict:
    """The customer learns how much and when. How it was sent is for the staff who handle money."""
    out = {"amount_satang": refund.amount_satang, "paid_on": refund.paid_on}
    if staff and can_see_slips:
        out |= {"method": refund.method, "reference": refund.reference,
                "note": refund.note, "recorded_by": refund.recorded_by}
    return out


def _shipping_out(m, *, staff: bool) -> dict:
    return {"code": m.code, "name": m.name if staff else localized(m, "name"), "kind": m.kind}


def _why(p, o: Order) -> str:
    if p.status == PaymentStatus.SURPLUS:
        return RefundReason.SURPLUS
    return RefundReason.CANCELLED if o.status == OrderStatus.CANCELLED else RefundReason.OVERPAID


def _receipt(o: Order, payments) -> dict | None:
    paid = next((p for p in payments if p.status == PaymentStatus.CONFIRMED and not p.is_test), None)
    if paid is None or o.status == OrderStatus.CANCELLED or not (settings.SHOP_LEGAL_NAME and settings.SHOP_ADDRESS and settings.SHOP_TAX_ID):
        return None
    return {"seller_name": settings.SHOP_LEGAL_NAME, "seller_address": settings.SHOP_ADDRESS, "seller_tax_id": settings.SHOP_TAX_ID,
            "paid_at": paid.confirmed_at, "paid_satang": paid.amount_satang, "method": paid.method}


def order_out(request, o: Order, *, staff: bool = False, can_see_slips: bool = True) -> dict:
    payments = list(o.payments.all())
    for p in payments:
        if p.status == PaymentStatus.PENDING and p.expires_at <= timezone.now():
            p.status = PaymentStatus.EXPIRED  # display only; the row is refreshed on the next charge
    main = main_payment(payments)
    others = [p for p in payments if p is not main]
    can_see_slips = staff and can_see_slips
    refunds = sorted((r for p in payments for r in p.refunds.all()), key=lambda r: r.pk, reverse=True)
    refund_outs = [_refund_out(r, staff=staff, can_see_slips=can_see_slips) for r in refunds]
    receipt = _receipt(o, payments)
    due = list(awaiting_refund().filter(order=o).order_by("id")) if payments else []
    return {
        "number": o.number, "token": o.public_token, "status": o.status,
        "forgotten": o.forgotten_at is not None, "customer_name": o.customer_name, "phone": o.phone,
        "shipping_method": _shipping_out(o.shipping_method, staff=staff), "requested_date": o.requested_date,
        "address_line": o.address_line, "subdistrict": o.subdistrict, "district": o.district,
        "province": o.province, "postal_code": o.postal_code, "address_unlisted": o.address_unlisted, "note": o.note,
        "items": [_item_out(i, staff=staff) for i in o.items.all()],
        "subtotal_satang": o.subtotal_satang, "shipping_fee_satang": o.shipping_fee_satang,
        "discount_satang": sum(i.line_discount_satang for i in o.items.all()),
        "coupon_code": o.coupon_code, "coupon_discount_satang": o.coupon_discount_satang, "shipping_waived": o.shipping_waived,
        "vat_satang": o.vat_satang, "total_satang": o.total_satang, "tracking_ref": o.tracking_ref,
        "created_at": o.created_at,
        "events": [_event_out(o, e, staff=staff) for e in o.events.all()],
        "payment": payment_out(request, main, include_qr=not staff, staff=can_see_slips),
        "other_payments": [payment_out(request, p, include_qr=False, staff=True) for p in others if can_see_slips and (p.last_slip or p.received_satang)],
        "other_qrs": [{"id": p.id, "account": _account_out(p.receiving_account), "created_at": p.created_at} for p in others
                      if p.status == PaymentStatus.EXPIRED and p.receiving_account_id and p.receiving_account_id != main.receiving_account_id],
        "pay_methods": methods_for(o) if not staff and o.status == OrderStatus.WAITING_PAYMENT else [],
        "fulfillment_branch": o.fulfillment_branch,
        "line_linked": bool(o.line_user_id),
        "line_link_url": None if o.line_user_id or not settings.LINE_OA_ID else line_link_url(o),
        "channel": o.channel, "needs_terms": o.needs_terms, "held_until": held_until(o),
        "created_by": o.created_by if staff else "", "customer_url": order_url(o) if staff else None,
        "receipt": receipt, "receipt_url": receipt_url(o) if staff and receipt else None,
        "refund": refund_outs[0] if refund_outs else None, "refunds": refund_outs,
        "refund_due_satang": sum(p.due_satang for p in due) or None,
        "refunds_due": [{"payment_id": p.id, "amount_satang": p.due_satang, "reason": _why(p, o)} for p in due] if staff else [],
    }
