"""An order the customer collects says when it is ready, and staff hear about new orders (docs/specs/back-office.md, parts 2 and 4)."""
import pytest

from maehai.inventory.models import Branch
from maehai.notifications.models import Outbox
from maehai.orders.models import Order
from tests.test_payments import charge, upload

pytestmark = pytest.mark.django_db
JSON = "application/json"


def move(c, number, to):
    return c.post(f"/api/admin/orders/{number}/status", {"status": to}, content_type=JSON)


def packing(place, **kw):
    n = place(**kw).json()["number"]
    Order.objects.filter(number=n).update(status="packing", shipping_fee_satang=0)
    return n


def test_the_customer_hears_that_it_is_ready_and_then_collects_it(client, place, staff_client):
    n = packing(place)
    Order.objects.filter(number=n).update(line_user_id="Ucustomer")
    r = move(staff_client, n, "ready")
    assert r.status_code == 200 and r.json()["status"] == "ready" and r.json()["events"][-1]["data"] == {"to": "ready"}
    message = Outbox.objects.get(audience="customer", kind="ready").text
    assert n in message and "พร้อมให้รับแล้ว" in message
    assert staff_client.get("/api/admin/reports/todo").json()["ready"] == 1 == len(staff_client.get("/api/admin/orders", {"status": "ready"}).json()["items"])
    assert move(staff_client, n, "done").status_code == 200
    assert staff_client.get("/api/admin/reports/todo").json()["ready"] == 0


def test_a_delivery_is_never_ready_for_pickup(place, staff_client):
    n = packing(place, shipping_method="cargo-ubon")
    r = move(staff_client, n, "ready")
    assert r.status_code == 409 and r.json()["code"] == "ONLY_PICKUP_IS_READY" and Order.objects.get(number=n).status == "packing"


def test_handing_over_at_once_still_works(place, staff_client):
    assert move(staff_client, packing(place), "done").status_code == 200


def test_goods_stay_set_aside_until_they_are_collected(stocked, place, staff_client):
    from maehai.inventory.models import StockReservation

    n = packing(place)
    before = set(StockReservation.objects.filter(order__number=n).values_list("state", flat=True))
    move(staff_client, n, "ready")
    assert set(StockReservation.objects.filter(order__number=n).values_list("state", flat=True)) == before


def test_cancelling_a_ready_order_needs_the_right_to_give_money_back(place, as_role, staff_client):
    n = packing(place)
    move(staff_client, n, "ready")
    assert move(as_role("sales"), n, "cancelled").status_code == 403
    assert move(staff_client, n, "cancelled").status_code == 200


def test_the_order_names_the_product_to_order_again(client, place):
    o = place().json()
    item = client.get(f"/api/orders/{o['number']}?token={o['token']}").json()["items"][0]
    assert item["sku"] in {v["sku"] for v in client.get(f"/api/catalog/products/{item['slug']}").json()["variants"]}


# ---------- what came in since staff last looked
def todo(c):
    return c.get("/api/admin/reports/todo").json()


def test_a_new_order_and_a_new_slip_are_news(client, place, staff_client):
    assert todo(staff_client)["newest_order"] is None and todo(staff_client)["newest_slip"] is None
    first, second = place().json(), place().json()
    assert todo(staff_client)["newest_order"] == {"id": Order.objects.get(number=second["number"]).pk, "order": second["number"]}
    charge(client, first)
    upload(client, first)
    assert todo(staff_client)["newest_slip"]["order"] == first["number"]


def test_an_order_staff_typed_in_is_no_news(place, staff_client):
    n = place().json()["number"]
    Order.objects.filter(number=n).update(created_by="owner")
    assert todo(staff_client)["newest_order"] is None


def test_news_only_for_those_who_may_see_it(client, place, as_role):
    from django.contrib.auth import get_user_model

    o = place().json()                                         # Srinarong's order
    charge(client, o)
    upload(client, o)
    sales, content = as_role("sales"), as_role("content")
    assert todo(sales)["newest_order"]["order"] == todo(sales)["newest_slip"]["order"] == o["number"]
    assert todo(content)["newest_order"] is None and todo(content)["newest_slip"] is None
    get_user_model().objects.get(username="user-sales").staff_profile.branches.set(Branch.objects.filter(code="changsanit"))
    assert todo(sales)["newest_order"] is None and todo(sales)["newest_slip"] is None
