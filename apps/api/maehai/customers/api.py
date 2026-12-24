"""Who buys, put together from the orders: there are no customer accounts. A customer is a phone number that has paid.

Addressed by the number of one of their orders, so no phone number ends up in an address or a server log."""
from datetime import datetime

from django.db.models import Count, Max, Min, Sum
from django.shortcuts import get_object_or_404
from ninja import Query, Router, Schema
from pydantic import Field

from maehai.core.auth import requires
from maehai.core.enums import CustomerSort, Perm
from maehai.orders.models import Order, OrderItem
from maehai.reports.overview import all_sales

router = Router(tags=["admin-customers"])
SHOWN_ORDERS, FAVOURITES = 50, 5
ORDER_BY = {CustomerSort.RECENT: "-last", CustomerSort.SPENT: "-spent", CustomerSort.ORDERS: "-orders"}


class CustomerOut(Schema):
    order: str                    # their latest paid order: the key for the page about them
    name: str                     # as written on that order
    phone: str
    line_linked: bool
    orders: int
    spent_satang: int
    first_at: datetime
    last_at: datetime


class CustomersOut(Schema):
    count: int
    items: list[CustomerOut]


class CustomersQuery(Schema):
    q: str = ""
    sort: CustomerSort = CustomerSort.RECENT
    limit: int = Field(default=25, ge=1, le=100)
    offset: int = Field(default=0, ge=0)


class FavouriteOut(Schema):
    name: str
    size: str
    quantity: int


class CustomerOrderOut(Schema):
    number: str
    status: str
    created_at: datetime
    total_satang: int | None


class CustomerDetailOut(CustomerOut):
    favourites: list[FavouriteOut]
    recent_orders: list[CustomerOrderOut]     # unpaid and cancelled ones too, newest first


def _customers():
    return all_sales(None).exclude(order__phone="").values("order__phone").annotate(
        orders=Count("id"), spent=Sum("amount_satang"), first=Min("confirmed_at"), last=Max("confirmed_at"), newest=Max("order_id"))


def _out(rows) -> list[dict]:
    rows = list(rows)
    newest = Order.objects.in_bulk([r["newest"] for r in rows])
    linked = set(Order.objects.filter(phone__in=[r["order__phone"] for r in rows]).exclude(line_user_id="").values_list("phone", flat=True))
    return [{"order": (o := newest[r["newest"]]).number, "name": o.customer_name, "phone": o.phone, "line_linked": o.phone in linked,
             "orders": r["orders"], "spent_satang": r["spent"], "first_at": r["first"], "last_at": r["last"]} for r in rows]


@router.get("/customers", response=CustomersOut, auth=requires(Perm.CUSTOMERS_VIEW))
def list_customers(request, params: Query[CustomersQuery]):
    rows = _customers()
    if q := params.q.strip():
        digits = "".join(c for c in q if c.isdigit())
        named = Order.objects.filter(customer_name__icontains=q).values("phone")
        rows = rows.filter(order__phone__contains=digits) if digits else rows.filter(order__phone__in=named)
    rows = rows.order_by(ORDER_BY[params.sort], "order__phone")
    return {"count": rows.count(), "items": _out(rows[params.offset:params.offset + params.limit])}


@router.get("/customers/{number}", response=CustomerDetailOut, auth=requires(Perm.CUSTOMERS_VIEW))
def customer(request, number: str):
    phone = get_object_or_404(Order.objects.exclude(phone=""), number=number).phone
    row = get_object_or_404(_customers(), order__phone=phone)
    items = OrderItem.objects.filter(order__in=all_sales(None).filter(order__phone=phone).values("order_id")) \
        .values("product_name", "variant_label").annotate(n=Sum("quantity")).order_by("-n", "product_name")[:FAVOURITES]
    return {**_out([row])[0],
            "favourites": [{"name": i["product_name"], "size": i["variant_label"], "quantity": i["n"]} for i in items],
            "recent_orders": [{"number": o.number, "status": o.status, "created_at": o.created_at, "total_satang": o.total_satang}
                              for o in Order.objects.filter(phone=phone)[:SHOWN_ORDERS]]}
