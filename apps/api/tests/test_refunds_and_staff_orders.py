"""Parts B and C of docs/specs/day-close.md: recording refunds, and orders staff place for a customer."""
from datetime import timedelta
from io import StringIO

import pytest
from django.core.management import call_command
from django.utils import timezone

from maehai.core.models import AuditLog
from maehai.inventory.models import Branch
from maehai.orders.models import Order, OrderEvent
from maehai.payments.models import Payment, Refund
from tests.conftest import login_as, make_staff
from tests.test_inventory import level
from tests.test_reports import paid_order
from tests.warehouse import NAEM, PEPPER

pytestmark = pytest.mark.django_db
JSON = "application/json"


def post(c, url, body=None):
    return c.post(url, body or {}, content_type=JSON)


# ---------------------------------------------------------------- B: refunds
@pytest.fixture
def owed(staff_client, place):
    """An order that was paid and then cancelled. Returns (number, amount)."""
    n, pid = paid_order(place, staff_client)
    assert post(staff_client, f"/api/admin/orders/{n}/status", {"status": "cancelled"}).status_code == 200
    return n, Payment.objects.get(pk=pid).amount_satang


def refund(c, n, amount, **over):
    return post(c, f"/api/admin/orders/{n}/refund", {"amount_satang": amount, "paid_on": timezone.localdate().isoformat(),
                                                    "method": "transfer", "reference": "TX-991", **over})


def cancelled_paid(c):
    r = c.get("/api/admin/reports/overview").json()
    return {"orders": r["current"]["cancelled_paid_orders"], "amount_satang": r["current"]["cancelled_paid_satang"],
            "waiting_orders": r["refunds_due"]["orders"], "waiting_satang": r["refunds_due"]["amount_satang"]}


def test_a_recorded_refund_clears_the_debt(staff_client, client, owed):
    n, amount = owed
    assert cancelled_paid(staff_client) == {"orders": 1, "amount_satang": amount, "waiting_orders": 1, "waiting_satang": amount}
    assert staff_client.get(f"/api/admin/orders/{n}").json()["refund_due_satang"] == amount
    waiting = lambda: [o["number"] for o in staff_client.get("/api/admin/orders", {"refund_due": "true"}).json()["items"]]
    assert waiting() == [n]

    r = refund(staff_client, n, amount)
    assert r.status_code == 200, r.content
    assert r.json()["refund_due_satang"] is None
    assert r.json()["refund"]["reference"] == "TX-991" and r.json()["refund"]["recorded_by"] == "owner"
    assert cancelled_paid(staff_client) == {"orders": 1, "amount_satang": amount, "waiting_orders": 0, "waiting_satang": 0}
    assert waiting() == []
    assert AuditLog.objects.filter(action="order.refund", target=n).count() == 1
    assert refund(staff_client, n, amount).status_code == 409 and Refund.objects.count() == 1


def test_the_customer_sees_the_refund_but_not_how_it_was_sent(staff_client, client, owed):
    n, amount = owed
    refund(staff_client, n, amount, note="โอนเข้าบัญชีแม่")
    o = client.get(f"/api/orders/{n}", {"token": Order.objects.get(number=n).public_token})
    assert o.json()["refund"]["amount_satang"] == amount and o.json()["refund"]["reference"] == ""
    assert "TX-991" not in o.content.decode() and "โอนเข้าบัญชีแม่" not in o.content.decode() and o.json()["created_by"] == ""


def test_refund_amounts_and_dates_are_checked(staff_client, owed):
    n, amount = owed
    today = timezone.localdate()
    assert refund(staff_client, n, amount + 1).status_code == 422
    assert refund(staff_client, n, 0).status_code == 422
    assert refund(staff_client, n, amount - 100).status_code == 422                       # less, and no reason
    assert refund(staff_client, n, amount, paid_on=(today + timedelta(days=1)).isoformat()).status_code == 422
    assert refund(staff_client, n, amount, paid_on=(today - timedelta(days=1)).isoformat()).status_code == 422   # before it was paid
    assert Refund.objects.count() == 0
    assert refund(staff_client, n, amount - 100, note="หักค่าธรรมเนียม").status_code == 200


def test_only_cancelled_paid_orders_can_be_refunded(staff_client, place):
    n, pid = paid_order(place, staff_client)
    assert refund(staff_client, n, 100, note="x").status_code == 409                     # paid, still on
    unpaid = place().json()["number"]
    post(staff_client, f"/api/admin/orders/{unpaid}/status", {"status": "cancelled"})
    assert refund(staff_client, unpaid, 100, note="x").status_code == 409                # never paid


def test_an_old_debt_stays_on_the_dashboard(staff_client, owed):
    n, amount = owed
    Payment.objects.filter(order__number=n).update(confirmed_at=timezone.now() - timedelta(days=200))
    assert cancelled_paid(staff_client) == {"orders": 0, "amount_satang": 0, "waiting_orders": 1, "waiting_satang": amount}


@pytest.mark.parametrize(("role", "status"), [("sales", 403), ("warehouse", 403), ("manager", 200)])
def test_who_may_record_a_refund(as_role, owed, role, status):
    n, amount = owed
    assert refund(as_role(role), n, amount).status_code == status


# ---------------------------------------------------------------- C: orders for a customer
@pytest.fixture
def for_customer(order_payload):
    def go(c, **over):
        body = {k: v for k, v in order_payload(**{"channel": "line", **over}).items() if k != "accepted_terms"}
        return post(c, "/api/admin/orders", body)
    return go


def seller(name="seller", branch="changsanit", role="sales"):
    make_staff(name, role).staff_profile.branches.set(Branch.objects.filter(code=branch))
    return login_as(name)


def test_same_price_as_the_shop_and_the_customer_agrees_before_paying(staff_client, client, place, for_customer):
    shop = place().json()
    r = for_customer(staff_client, channel="phone")
    assert r.status_code == 201, r.content
    o = r.json()
    assert (o["total_satang"], o["status"]) == (shop["total_satang"], "waiting_payment")
    assert (o["channel"], o["created_by"]) == ("phone", "owner") and o["number"] in o["customer_url"] and o["token"] in o["customer_url"]
    assert shop["channel"] == "online" and shop["needs_terms"] is False

    url, q = f"/api/orders/{o['number']}", f"token={o['token']}"
    assert o["needs_terms"] and client.post(f"/api/payments/{o['number']}/charge?{q}").status_code == 409
    assert client.post(f"{url}/accept-terms?token=wrong").status_code == 404
    accepted = client.post(f"{url}/accept-terms?{q}")
    assert accepted.status_code == 200 and accepted.json()["needs_terms"] is False
    client.post(f"{url}/accept-terms?{q}")
    assert OrderEvent.objects.filter(order__number=o["number"], kind="terms").count() == 1
    assert client.post(f"/api/payments/{o['number']}/charge?{q}").json()["qr_payload"]


def test_staff_orders_hold_stock_for_a_day(stocked, place, for_customer):
    items = [{"sku": PEPPER, "quantity": 2}]
    n = for_customer(stocked, items=items).json()["number"]
    shop = place(items=items).json()["number"]
    assert level("srinarong", PEPPER).reserved == 4
    expire = lambda: call_command("expire_unpaid_orders", stdout=StringIO())
    status = lambda x: Order.objects.get(number=x).status
    Order.objects.update(created_at=timezone.now() - timedelta(minutes=61))
    expire()
    assert (status(n), status(shop)) == ("waiting_payment", "cancelled") and level("srinarong", PEPPER).reserved == 2
    Order.objects.update(created_at=timezone.now() - timedelta(hours=25))
    expire()
    assert status(n) == "cancelled" and level("srinarong", PEPPER).reserved == 0


def test_a_price_cannot_be_sent_and_online_is_not_a_choice(seeded, staff_client, for_customer, order_payload):
    dear = for_customer(staff_client).json()["total_satang"]
    cheap = for_customer(staff_client, items=[{**i, "unit_price_satang": 1} for i in order_payload()["items"]])
    assert cheap.status_code == 201, cheap.content
    assert cheap.json()["total_satang"] == dear
    assert for_customer(staff_client, channel="online").status_code == 422


def test_sales_staff_order_only_for_their_branch(stocked, for_customer):
    c = seller()
    options = c.get("/api/admin/order-options").json()
    assert [m["code"] for m in options["methods"]] == ["pickup-changsanit"]
    items = [{"sku": NAEM, "quantity": 1}]
    assert for_customer(c, items=items, shipping_method="pickup-srinarong").status_code == 403
    assert for_customer(c, items=items, shipping_method="cargo-ubon").status_code == 403       # delivery ships from the central warehouse
    r = for_customer(c, items=items, shipping_method="pickup-changsanit")
    assert r.status_code == 201 and c.get(f"/api/admin/orders/{r.json()['number']}").status_code == 200


def test_an_order_another_branch_would_have_to_fill_leaves_nothing_behind(stocked, for_customer):
    """Srinarong has 5 naem and so has Changsanit. The first order empties Srinarong, so the next delivery would ship from Changsanit."""
    c = seller(branch="srinarong")
    assert for_customer(c, items=[{"sku": NAEM, "quantity": 5}], shipping_method="cargo-ubon").status_code == 201
    r = for_customer(c, items=[{"sku": NAEM, "quantity": 5}], shipping_method="cargo-ubon")
    assert r.status_code == 409 and Order.objects.count() == 1 and level("changsanit", NAEM).reserved == 0


def test_options_show_todays_price_and_what_is_left(stocked):
    sizes = {v["sku"]: v for p in stocked.get("/api/admin/order-options").json()["products"] for v in p["variants"]}
    assert sizes[PEPPER]["available"] == 5 and sizes[PEPPER]["price_satang"] > 0
    assert any(v["available"] is None for v in sizes.values())


@pytest.mark.parametrize(("role", "status"), [("warehouse", 403), ("branch_manager", 403), ("content", 403), ("sales", 201), ("manager", 201)])
def test_who_may_order_for_a_customer(seeded, as_role, for_customer, role, status):
    assert for_customer(as_role(role)).status_code == status


def test_the_list_can_be_filtered_by_channel(staff_client, place, for_customer):
    shop, line = place().json()["number"], for_customer(staff_client).json()["number"]
    listed = lambda **q: {o["number"] for o in staff_client.get("/api/admin/orders", q).json()["items"]}
    assert listed(channel="line") == {line} and listed(channel="online") == {shop} and listed() == {shop, line}
