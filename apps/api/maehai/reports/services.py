"""What staff have to do now, and how promotions and coupons did. The sales figures are in overview.py."""
from datetime import date, datetime, timedelta

from django.conf import settings
from django.db.models import Count, F, Sum
from django.utils import timezone

from maehai.catalog.models import ProductVariant, Promotion
from maehai.core.dates import day_range
from maehai.coupons.models import Coupon, CouponRedemption
from maehai.inventory.lots import expiring
from maehai.inventory.models import Document
from maehai.inventory.services import low_stock_count
from maehai.orders.models import MONEY_IN_STATUSES, Order, OrderItem, OrderStatus
from maehai.payments.accounts import changed_lately
from maehai.payments.gateways import is_sandbox
from maehai.payments.models import PaymentSlip
from maehai.payments.services import awaiting_review


def _window(days: int, end: date | None = None) -> tuple[datetime, datetime, date]:
    """[start, end) in local time covering the last `days` days including today."""
    last = end or timezone.localdate()
    first = last - timedelta(days=days - 1)
    return (*day_range(first, last), first)


def todo(branch_ids: set[int] | None = None) -> dict:
    """What staff need to act on right now, at these branches (None = all of them)."""
    orders, slips = Order.objects.all(), awaiting_review()
    arriving = Document.objects.filter(status__in=Document.ON_THE_WAY)
    if branch_ids is not None:
        orders = orders.filter(fulfillment_branch_id__in=branch_ids)
        slips = slips.filter(order__fulfillment_branch_id__in=branch_ids)
        arriving = arriving.filter(to_branch_id__in=branch_ids)
    by_status = dict(orders.values_list("status").annotate(n=Count("id")))
    return {
        "slips_to_check": slips.count(),
        "pending_quote": by_status.get(OrderStatus.PENDING_QUOTE, 0),
        "waiting_payment": by_status.get(OrderStatus.WAITING_PAYMENT, 0) - slips.filter(order__status=OrderStatus.WAITING_PAYMENT).count(),
        "to_pack": by_status.get(OrderStatus.PAID, 0),
        "ready": by_status.get(OrderStatus.READY, 0),
        "low_stock": low_stock_count(branch_ids),
        "slips_to_receive": arriving.count(),
        "expiring": expiring(branch_ids, settings.EXPIRY_WARNING_DAYS).count(),
        "test_mode": is_sandbox(),
        "account_change": {"account": str(changed), "at": changed.activated_at, "by": changed.activated_by} if (changed := changed_lately()) else None,
    }


def newest_order(branch_ids: set[int] | None) -> dict | None:
    """The last order a customer placed. Staff know about the ones they typed in themselves."""
    qs = Order.objects.filter(created_by="")
    if branch_ids is not None:
        qs = qs.filter(fulfillment_branch_id__in=branch_ids)
    return qs.order_by("-id").values("id", order=F("number")).first()


def newest_slip(branch_ids: set[int] | None) -> dict | None:
    qs = PaymentSlip.objects.all()
    if branch_ids is not None:
        qs = qs.filter(payment__order__fulfillment_branch_id__in=branch_ids)
    return qs.order_by("-id").values("id", order=F("payment__order__number")).first()


# ---------------------------------------------------------------- campaign effectiveness
def _variant_ids(promo) -> list[int]:
    qs = ProductVariant.objects.filter(is_active=True)
    if promo.scope == Promotion.Scope.PRODUCTS:
        qs = qs.filter(product__in=promo.products.all())
    elif promo.scope == Promotion.Scope.CATEGORIES:
        qs = qs.filter(product__category__in=promo.categories.all())
    return list(qs.values_list("id", flat=True))


def _units(variant_ids, start, end) -> int:
    return OrderItem.objects.filter(variant_id__in=variant_ids, order__status__in=MONEY_IN_STATUSES,
                                    order__created_at__gte=start, order__created_at__lt=end).exclude(order__payments__is_test=True).aggregate(q=Sum("quantity"))["q"] or 0


def campaign_report(days: int = 30) -> dict:
    """How well each promotion and coupon did in the last `days` days.

    Promotions: units sold during the promotion per day, against the same number of days just before it started,
    for the same products. The change between the two is the lift. Only paid orders count.
    Coupons: uses, goods sold with them, discount given, and cancelled uses (which give the use back).
    """
    now = timezone.now()
    start, end, _ = _window(days)
    promotions = []
    for promo in Promotion.objects.prefetch_related("products", "categories").order_by("-starts_at"):
        p_from = max(promo.starts_at, start)
        p_to = min(promo.ends_at or now, end, now)
        if p_to <= p_from:
            continue                                   # not running in this window
        items = OrderItem.objects.filter(promotion=promo, order__status__in=MONEY_IN_STATUSES,
                                         order__created_at__gte=start, order__created_at__lt=end).exclude(order__payments__is_test=True)
        rows = list(items.values_list("unit_price_satang", "list_price_satang", "quantity", "order_id"))
        orders = len({r[3] for r in rows})
        units = sum(r[2] for r in rows)
        revenue = sum(r[0] * r[2] for r in rows)
        discount = sum(((r[1] or r[0]) - r[0]) * r[2] for r in rows)

        length = p_to - p_from
        ids = _variant_ids(promo)
        per_day = _units(ids, p_from, p_to) / (length.total_seconds() / 86400)
        before = _units(ids, p_from - length, p_from) / (length.total_seconds() / 86400)
        promotions.append({
            "id": promo.id, "name": promo.name, "discount": promo.discount, "scope": promo.scope,
            "starts_at": promo.starts_at, "ends_at": promo.ends_at, "orders": orders, "units": units,
            "revenue_satang": revenue, "discount_satang": discount,
            "units_per_day": round(per_day, 2), "units_per_day_before": round(before, 2),
            "lift_percent": round((per_day - before) / before * 100) if before > 0 else None,
        })

    coupons = []
    for coupon in Coupon.objects.order_by("-created_at"):
        reds = CouponRedemption.objects.filter(coupon=coupon, created_at__gte=start, created_at__lt=end)
        if not reds.exists():
            continue
        active = reds.filter(released_at__isnull=True)
        counted = Order.objects.filter(coupon_redemption__in=active, status__in=MONEY_IN_STATUSES).exclude(payments__is_test=True)
        goods = [(o.subtotal_satang, o.coupon_discount_satang, o.shipping_waived) for o in counted]
        discount = sum(g[1] for g in goods)
        coupons.append({
            "id": coupon.id, "code": coupon.code, "name": coupon.name, "discount": coupon.discount,
            "uses": active.count(), "cancelled": reds.filter(released_at__isnull=False).count(),
            "orders": len(goods), "revenue_satang": sum(g[0] - g[1] for g in goods),
            "discount_satang": discount, "average_discount_satang": discount // len(goods) if goods else 0,
            "free_shipping_orders": sum(1 for g in goods if g[2]),
        })
    return {"days": days, "promotions": promotions, "coupons": coupons}
