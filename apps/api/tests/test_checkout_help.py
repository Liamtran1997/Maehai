"""What the checkout and the order page tell the customer before anything goes wrong (docs/specs/checkout.md)."""
from datetime import timedelta
from io import StringIO

import pytest
from django.core.management import call_command
from django.utils import timezone

from maehai.inventory.models import StockLevel, StockReservation
from maehai.orders.models import Order
from tests.test_payments import charge, upload
from tests.warehouse import NAEM, PEPPER

pytestmark = pytest.mark.django_db
JSON = "application/json"


def stock(client, *items):
    r = client.post("/api/shipping/stock", {"items": [{"sku": s, "quantity": q} for s, q in items]}, content_type=JSON)
    assert r.status_code == 200, r.content
    return {m["code"]: m["short"] for m in r.json()}


def test_each_branch_says_what_it_is_short_of(client, stocked):
    """Srinarong has 5 pepper and 5 naem, Changsanit 5 naem and no pepper."""
    by = stock(client, (PEPPER, 2), (NAEM, 5))
    assert by["pickup-srinarong"] == [] and by["pickup-changsanit"] == [{"sku": PEPPER, "left": 0}]
    assert by["cargo-ubon"] == by["parcel"] == []                  # one branch can fill it all
    assert stock(client, (PEPPER, 6))["parcel"] == [{"sku": PEPPER, "left": 5}]
    assert not StockReservation.objects.exists()                   # asking holds nothing


def test_the_hint_agrees_with_what_an_order_gets(client, place, stocked):
    StockLevel.objects.filter(branch__code="srinarong", variant__sku=PEPPER).update(online_quota=3)
    assert place(items=[{"sku": PEPPER, "quantity": 2}]).status_code == 201
    assert stock(client, (PEPPER, 2))["pickup-srinarong"] == [{"sku": PEPPER, "left": 1}]
    r = place(items=[{"sku": PEPPER, "quantity": 2}])
    assert r.status_code == 409 and r.json()["code"] == "BRANCH_IS_SHORT" and r.json()["params"]["items"][0]["left"] == 1
    assert r.json()["params"]["branch"]
    assert place(items=[{"sku": PEPPER, "quantity": 6}], shipping_method="cargo-ubon").json()["code"] == "NOT_ENOUGH_FOR_ORDER"


def test_goods_that_are_not_counted_are_never_short(client, seeded):
    assert not any(stock(client, (PEPPER, 99)).values())


@pytest.mark.parametrize("items", [[], [{"sku": PEPPER, "quantity": 0}], [{"sku": PEPPER, "quantity": 1}] * 41])
def test_a_bad_cart_is_refused(client, seeded, items):
    assert client.post("/api/shipping/stock", {"items": items}, content_type=JSON).status_code == 422


def held(client, o):
    return client.get(f"/api/orders/{o['number']}", {"token": o["token"]}).json()["held_until"]


def test_the_customer_sees_when_the_order_is_let_go(client, place, seeded, settings):
    settings.ORDER_UNPAID_EXPIRY_MINUTES = 60
    o = place().json()
    order = Order.objects.get(number=o["number"])
    from maehai.orders.services import held_until

    assert held_until(order) == order.created_at + timedelta(minutes=60) and held(client, o)
    # The promise and the job that cancels must agree on both sides of the moment.
    for minutes, status in ((59, "waiting_payment"), (61, "cancelled")):
        Order.objects.filter(pk=order.pk).update(created_at=timezone.now() - timedelta(minutes=minutes))
        fresh = Order.objects.get(pk=order.pk)
        assert (held_until(fresh) > timezone.now()) == (status == "waiting_payment")
        call_command("expire_unpaid_orders", stdout=StringIO())
        assert Order.objects.get(pk=order.pk).status == status
    assert held(client, o) is None


def test_the_time_starts_over_after_a_quote_or_a_refused_slip(client, place, staff_client):
    o = place(shipping_method="cargo-ubon").json()
    assert o["held_until"] is None                                 # the shop has not told the fee yet
    Order.objects.filter(number=o["number"]).update(created_at=timezone.now() - timedelta(hours=3))
    staff_client.post(f"/api/admin/orders/{o['number']}/fee", {"fee_satang": 1000}, content_type=JSON)
    first = held(client, o)
    assert first > timezone.now().isoformat()
    charge(client, o)
    pid = upload(client, o).json()["id"]
    assert held(client, o) is None                                 # a slip is with the shop: nothing runs out
    staff_client.post(f"/api/admin/payments/{pid}/reject", {"reason": "x"}, content_type=JSON)
    assert held(client, o) > first


def test_an_order_staff_placed_is_held_longer(place, seeded, settings):
    from maehai.orders.services import held_until

    settings.STAFF_ORDER_EXPIRY_HOURS = 24
    Order.objects.filter(number=place().json()["number"]).update(created_by="owner")
    order = Order.objects.get()
    assert held_until(order) == order.created_at + timedelta(hours=24)
