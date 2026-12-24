"""Money in and money out, one line each, for the bookkeeper. Follows the bank: what arrived on the day it was confirmed, also
when the order was cancelled later, and what was sent back on the day it was sent. So it differs from the revenue on the
overview, which leaves cancelled orders out. docs/specs/dashboard.md, part 11."""
from django.utils import timezone

from maehai.core.dates import day_start
from maehai.core.enums import LedgerKind
from maehai.payments.models import Payment, PaymentStatus, Refund

from .windows import Window


def _common(order) -> dict:
    return {"order": order.number, "order_status": order.status, "channel": order.channel, "branch": order.fulfillment_branch.name if order.fulfillment_branch else ""}


def ledger(w: Window) -> list[dict]:
    rows = []
    for p in Payment.objects.filter(is_test=False, confirmed_at__gte=w.start, confirmed_at__lt=w.end,
                                    status__in=(PaymentStatus.CONFIRMED, PaymentStatus.SHORT, PaymentStatus.SURPLUS)) \
            .select_related("order__fulfillment_branch").prefetch_related("slips"):
        sold = p.status == PaymentStatus.CONFIRMED           # too little, or too late: money that arrived without a sale
        shipping = (p.order.shipping_fee_satang or 0) if sold else 0
        rows.append({**_common(p.order), "kind": LedgerKind.RECEIVED, "at": p.confirmed_at, "method": p.method,
                     "amount_satang": p.amount_satang if p.received_satang is None else p.received_satang,
                     "goods_satang": p.amount_satang - shipping if sold else 0, "shipping_satang": shipping, "vat_satang": p.order.vat_satang if sold else 0,
                     "fee_satang": p.fee_satang or 0, "reference": p.provider_ref or next((s.transaction_ref for s in p.slips.all() if s.transaction_ref), "")})
    for r in Refund.objects.filter(payment__is_test=False, paid_on__gte=w.first, paid_on__lte=w.last).select_related("payment__order__fulfillment_branch"):
        rows.append({**_common(r.payment.order), "kind": LedgerKind.REFUNDED, "at": day_start(r.paid_on), "method": r.method, "amount_satang": r.amount_satang,
                     "goods_satang": 0, "shipping_satang": 0, "vat_satang": 0, "fee_satang": 0, "reference": r.reference})
    return sorted(rows, key=lambda r: (timezone.localtime(r["at"]), r["order"]))
