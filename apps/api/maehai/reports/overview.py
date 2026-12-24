"""The figures of the overview page, for the chosen days and for the days they are compared with.

Counted on a cash basis: a sale belongs to the moment its payment was CONFIRMED. Cancelled, unpaid and sandbox orders are
never sales. Every table is built from the same payments (`all_sales`), so each adds up to the revenue.
What each figure means: docs/specs/dashboard.md, part 6.
"""
from collections.abc import Callable
from datetime import datetime, timedelta

from django.db.models import Count, F, Min, Q, Sum
from django.db.models.functions import Coalesce, ExtractHour, TruncDate

from maehai.catalog.models import Product
from maehai.core.enums import ChartUnit
from maehai.core.i18n import localized
from maehai.inventory.models import Branch, StockMovement
from maehai.orders.models import Order, OrderItem, OrderStatus
from maehai.payments.models import Payment, PaymentStatus
from maehai.payments.services import awaiting_refund
from maehai.shipping.models import ShippingMethod

from .windows import Window

DAILY_UP_TO = 62          # longer than two months: one point a week
BEST_SELLERS, MOVERS = 10, 5
MONEY_ARRIVED = (PaymentStatus.CONFIRMED, PaymentStatus.SHORT, PaymentStatus.SURPLUS)

Branches = set[int] | None        # None = every branch, also orders without one


def _at(qs, branches: Branches, field: str):
    return qs if branches is None else qs.filter(**{f"{field}__in": branches})


def _received(branches: Branches):
    """Payments confirmed at any time, whatever happened to the order afterwards."""
    return _at(Payment.objects.filter(is_test=False, status=PaymentStatus.CONFIRMED), branches, "order__fulfillment_branch_id")


def all_sales(branches: Branches):
    """What counts as sales. An order cancelled after payment leaves the day it was paid on, even if that day is over."""
    return _received(branches).exclude(order__status=OrderStatus.CANCELLED)


def _in(qs, w: Window, field: str = "confirmed_at"):
    return qs.filter(**{f"{field}__gte": w.start, f"{field}__lt": w.end})


def _customers(sales, w: Window) -> tuple[int, int]:
    """(new, returning). New = the first paid order anywhere in the shop falls in these days, also when one branch is shown.
    Orders whose customer was forgotten (orders/privacy.py) belong to nobody."""
    phones = sales.values("order__phone")
    first = all_sales(None).filter(order__phone__in=phones).exclude(order__phone="").values("order__phone").annotate(first=Min("confirmed_at"))
    total, new = first.count(), first.filter(first__gte=w.start).count()
    return new, total - new


def _figures(w: Window, branches: Branches) -> dict:
    sales = _in(all_sales(branches), w)
    money = sales.aggregate(
        orders=Count("id"), revenue=Sum("amount_satang"), shipping=Sum("order__shipping_fee_satang"), coupon=Sum("order__coupon_discount_satang"),
        free=Count("id", filter=Q(order__shipping_waived=True)))
    promotion = OrderItem.objects.filter(order__in=sales.values("order_id"), list_price_satang__gt=F("unit_price_satang")) \
        .aggregate(s=Sum((F("list_price_satang") - F("unit_price_satang")) * F("quantity")))["s"] or 0
    placed = _in(_at(Order.objects.exclude(payments__is_test=True), branches, "fulfillment_branch_id"), w, "created_at")
    paid_for = Payment.objects.filter(status__in=MONEY_ARRIVED).values("order_id")
    gone = _in(_received(branches), w).filter(order__status=OrderStatus.CANCELLED).aggregate(n=Count("id"), s=Sum("amount_satang"))
    moved = _in(_at(StockMovement.objects.all(), branches, "branch_id"), w, "created_at")
    waste = moved.filter(reason=StockMovement.Reason.WASTE).aggregate(value=Sum("value_satang"), unpriced=Sum("delta", filter=Q(value_satang=None)))
    counter = moved.filter(reason=StockMovement.Reason.COUNTER_SALE).aggregate(s=Sum("delta"))["s"] or 0
    new, returning = _customers(sales, w)
    revenue, orders, shipping = money["revenue"] or 0, money["orders"], money["shipping"] or 0
    return {
        "revenue_satang": revenue, "goods_satang": revenue - shipping, "shipping_satang": shipping,
        "paid_orders": orders, "avg_order_satang": revenue // orders if orders else 0,
        "new_customers": new, "returning_customers": returning,
        "discount_satang": promotion + (money["coupon"] or 0), "promotion_discount_satang": promotion, "coupon_discount_satang": money["coupon"] or 0,
        "free_shipping_orders": money["free"],
        "orders_created": placed.count(),
        "cancelled_unpaid_orders": placed.filter(status=OrderStatus.CANCELLED).exclude(pk__in=paid_for).count(),
        "cancelled_paid_orders": gone["n"], "cancelled_paid_satang": gone["s"] or 0,
        "waste_satang": waste["value"] or 0, "waste_units_without_value": -(waste["unpriced"] or 0),
        "counter_units": -counter,
    }


# ---------------------------------------------------------------- the chart
def _points(w: Window, unit: ChartUnit, branches: Branches) -> list[dict]:
    """Every hour, day or week of the window in order, those without sales too."""
    sales = _in(all_sales(branches), w)
    if unit == ChartUnit.HOUR:
        found = {r["h"]: r["s"] for r in sales.annotate(h=ExtractHour("confirmed_at")).values("h").annotate(s=Sum("amount_satang"))}
        hours = (w.until - w.start) // timedelta(hours=1) + 1 if w.until else 24
        return [{"first": w.first, "last": w.first, "hour": h, "revenue_satang": found.get(h, 0)} for h in range(min(hours, 24))]
    found = {r["d"]: r["s"] for r in sales.annotate(d=TruncDate("confirmed_at")).values("d").annotate(s=Sum("amount_satang"))}
    out: list[dict] = []
    for day in (w.first + timedelta(days=i) for i in range(w.days)):
        if unit == ChartUnit.DAY or not out or day.weekday() == 0:
            out.append({"first": day, "last": day, "hour": None, "revenue_satang": 0})
        out[-1]["last"] = day
        out[-1]["revenue_satang"] += found.get(day, 0)
    return out


def _unit(w: Window, before: Window | None) -> ChartUnit:
    longest = max(w.days, before.days if before else 0)
    return ChartUnit.HOUR if longest == 1 else ChartUnit.DAY if longest <= DAILY_UP_TO else ChartUnit.WEEK


# ---------------------------------------------------------------- tables
def _paired(count: Callable[[Window], dict], w: Window, before: Window | None, empty: dict) -> dict:
    """{key: (now, before)} for every key that appears in either; before is None when nothing is compared."""
    now, then = count(w), count(before) if before else {}
    return {k: (now.get(k, empty), then.get(k, empty) if before else None) for k in [*now, *(k for k in then if k not in now)]}


def _split(field: str, branches: Branches, **extra) -> Callable[[Window], dict]:
    """Sales per value of `field`."""
    def count(w: Window) -> dict:
        rows = _in(all_sales(branches), w).values(key=F(field)).annotate(revenue_satang=Coalesce(Sum("amount_satang"), 0), orders=Count("id"), **extra)
        return {r.pop("key"): r for r in rows}
    return count


def _by_money(row: dict) -> tuple:
    return -row["current"]["revenue_satang"], -(row["previous"] or row["current"])["revenue_satang"], str(row["name"] or row["key"])


def _rows(pairs: dict, name: Callable = lambda key: None) -> list[dict]:
    return sorted(({"key": str(k), "name": name(k), "current": a, "previous": b} for k, (a, b) in pairs.items()), key=_by_money)


def _by_branch(w: Window, before: Window | None, branches: Branches) -> list[dict]:
    empty = {"revenue_satang": 0, "orders": 0, "pickup_satang": 0}
    pickup = Coalesce(Sum("amount_satang", filter=Q(order__shipping_method__kind=ShippingMethod.Kind.PICKUP)), 0)
    pairs = _paired(_split("order__fulfillment_branch_id", branches, pickup_satang=pickup), w, before, empty)
    known = {b.id: b for b in Branch.objects.all()}
    for b in known.values():                                 # an open branch without sales is news too
        if b.is_active and (branches is None or b.id in branches):
            pairs.setdefault(b.id, (empty, empty if before else None))
    return sorted(({"code": known[k].code if k else None, "name": localized(known[k], "name") if k else None,
                    "is_central": bool(k) and known[k].kind == Branch.Kind.CENTRAL, "current": a, "previous": b} for k, (a, b) in pairs.items()),
                  key=lambda r: (r["code"] is None, -r["current"]["revenue_satang"], r["name"] or ""))


def _products(w: Window, before: Window | None, branches: Branches) -> dict:
    def count(window: Window) -> dict:
        rows = OrderItem.objects.filter(order__in=_in(all_sales(branches), window).values("order_id")).values(key=F("variant__product_id")) \
            .annotate(goods_satang=Sum(F("unit_price_satang") * F("quantity"))).annotate(quantity=Sum("quantity"))
        return {r.pop("key"): r for r in rows}

    pairs = _paired(count, w, before, {"quantity": 0, "goods_satang": 0})
    names = {p.id: localized(p, "name") for p in Product.objects.filter(pk__in=pairs)}
    rows = sorted(({"id": k, "name": names[k], "current": a, "previous": b} for k, (a, b) in pairs.items()), key=lambda r: r["name"])
    change = lambda r: r["current"]["quantity"] - r["previous"]["quantity"]
    moved = sorted((r for r in rows if before and change(r)), key=change)
    return {
        "best": sorted((r for r in rows if r["current"]["quantity"]), key=lambda r: -r["current"]["quantity"])[:BEST_SELLERS],
        "up": [r for r in reversed(moved) if change(r) > 0][:MOVERS],
        "down": [r for r in moved if change(r) < 0][:MOVERS],
    }


def _refunds_due(branches: Branches) -> dict:
    """Not only from these days: old debts must not drop out of sight."""
    due = _at(awaiting_refund(), branches, "order__fulfillment_branch_id").aggregate(n=Count("order_id", distinct=True), s=Sum("due_satang"))
    return {"orders": due["n"], "amount_satang": due["s"] or 0}


def first_sale() -> datetime | None:
    return all_sales(None).aggregate(first=Min("confirmed_at"))["first"]


def overview(w: Window, before: Window | None, branches: Branches) -> dict:
    """`before` with no sale anywhere yet in or ahead of it is reported, but compared with nothing: it has no figures, not zeroes."""
    began = first_sale()
    has_data = before is not None and began is not None and began < before.end
    then = before if has_data else None
    unit = _unit(w, then)
    methods = {m.id: localized(m, "name") for m in ShippingMethod.objects.all()}
    empty = {"revenue_satang": 0, "orders": 0}
    fee = Coalesce(Sum("fee_satang"), 0)
    return {
        "period": w, "compared_with": before, "compare_has_data": has_data,
        "overlaps": before is not None and before.start < w.end and w.start < before.end,
        "first_sale_at": began,
        "current": _figures(w, branches), "previous": _figures(then, branches) if then else None,
        "chart": {"unit": unit, "current": _points(w, unit, branches), "previous": _points(then, unit, branches) if then else None},
        "by_branch": _by_branch(w, then, branches),
        "products": _products(w, then, branches),
        "by_channel": _rows(_paired(_split("order__channel", branches), w, then, empty)),
        "by_shipping": _rows(_paired(_split("order__shipping_method_id", branches), w, then, empty), methods.get),
        "by_payment": _rows(_paired(_split("method", branches, fee_satang=fee), w, then, {**empty, "fee_satang": 0})),
        "refunds_due": _refunds_due(branches),
    }
