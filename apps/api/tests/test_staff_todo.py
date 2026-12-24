"""Every number under "things to do" opens a list with exactly that many rows (docs/specs/back-office.md, part 1)."""
import pytest

from maehai.orders.models import Order
from tests.test_payments import charge, upload
from tests.warehouse import CENTRAL, PEPPER, stock_in

pytestmark = pytest.mark.django_db
JSON = "application/json"
CHANGSANIT = "changsanit"


def orders(c, **query):
    return {o["number"]: o["slip_to_check"] for o in c.get("/api/admin/orders", query).json()["items"]}


def test_a_sent_slip_moves_the_order_from_waiting_to_checking(client, place, staff_client):
    unpaid, sent = place().json(), place().json()
    charge(client, sent)
    upload(client, sent)
    todo = staff_client.get("/api/admin/reports/todo").json()
    checking = orders(staff_client, slip="true")
    waiting = orders(staff_client, status="waiting_payment", slip="false")
    assert checking == {sent["number"]: True} and len(checking) == todo["slips_to_check"]
    assert waiting == {unpaid["number"]: False} and len(waiting) == todo["waiting_payment"]
    assert orders(staff_client) == {**checking, **waiting}

    pid = Order.objects.get(number=sent["number"]).payments.get().pk
    staff_client.post(f"/api/admin/payments/{pid}/reject", {"reason": "x"}, content_type=JSON)
    assert orders(staff_client, slip="true") == {} and len(orders(staff_client, status="waiting_payment", slip="false")) == 2


def test_the_list_only_shows_slips_of_the_persons_own_branches(client, place, as_role):
    from django.contrib.auth import get_user_model

    from maehai.inventory.models import Branch

    sales = as_role("sales")
    get_user_model().objects.get(username="user-sales").staff_profile.branches.set(Branch.objects.filter(code=CHANGSANIT))
    o = place().json()                                                    # Srinarong's order
    charge(client, o)
    upload(client, o)
    assert orders(sales, slip="true") == {} and sales.get("/api/admin/reports/todo").json()["slips_to_check"] == 0


def test_slips_on_the_way_match_the_count(stocked, as_role):
    from django.contrib.auth import get_user_model

    from maehai.inventory.models import Branch

    stock_in(stocked, CENTRAL, PEPPER, 10)
    r = stocked.post("/api/admin/inventory/documents/transfers",
                       {"to_branch": CHANGSANIT, "vehicle": "x", "lines": [{"sku": PEPPER, "quantity": 1}]}, content_type=JSON)
    listed = lambda c: [d["number"] for d in c.get("/api/admin/inventory/documents", {"arriving": "true"}).json()]
    assert listed(stocked) == [r.json()["number"]]                      # the receipt above is already in
    sender = as_role("warehouse")
    get_user_model().objects.get(username="user-warehouse").staff_profile.branches.set(Branch.objects.filter(code=CENTRAL))
    assert listed(sender) == [] and sender.get("/api/admin/reports/todo").json()["slips_to_receive"] == 0


def test_an_order_with_an_unchecked_slip_cannot_be_cancelled(client, place, staff_client, stocked):
    """The money may have arrived: it must end up confirmed (then owed back) or refused, never forgotten."""
    from tests.test_inventory import level

    o = place(items=[{"sku": PEPPER, "quantity": 1}]).json()
    charge(client, o)
    pid = upload(client, o).json()["id"]
    cancel = lambda: staff_client.post(f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"}, content_type=JSON)
    r = cancel()
    assert r.status_code == 409 and r.json()["code"] == "CHECK_SLIP_BEFORE_CANCEL"
    assert Order.objects.get().status == "waiting_payment" and level("srinarong", PEPPER).reserved == 1

    staff_client.post(f"/api/admin/payments/{pid}/confirm", content_type="application/json")
    r = cancel()
    assert r.status_code == 200 and r.json()["refund_due_satang"] == o["total_satang"]
    assert staff_client.get("/api/admin/reports/todo").json()["slips_to_check"] == 0


def test_it_can_be_cancelled_once_the_slip_is_refused(client, place, staff_client):
    o = place().json()
    charge(client, o)
    pid = upload(client, o).json()["id"]
    staff_client.post(f"/api/admin/payments/{pid}/reject", {"reason": "x"}, content_type=JSON)
    r = staff_client.post(f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"}, content_type=JSON)
    assert r.status_code == 200 and r.json()["refund_due_satang"] is None
    assert staff_client.get("/api/admin/reports/todo").json()["slips_to_check"] == 0


def test_one_order_that_cannot_expire_does_not_stop_the_others(place, seeded, monkeypatch):
    from datetime import timedelta
    from io import StringIO

    from django.core.management import call_command
    from django.utils import timezone

    from maehai.core.errors import ApiError
    from maehai.orders import messages, services

    first = place().json()["number"]
    place()
    Order.objects.update(created_at=timezone.now() - timedelta(hours=2))
    real = services.staff_set_status

    def slip_arrives_late(order, *args, **kw):
        if order.number == first:
            raise ApiError(409, messages.CHECK_SLIP_BEFORE_CANCEL)
        return real(order, *args, **kw)

    monkeypatch.setattr(services, "staff_set_status", slip_arrives_late)
    out = StringIO()
    call_command("expire_unpaid_orders", stdout=out)
    assert "Cancelled 1 " in out.getvalue() and Order.objects.filter(status="cancelled").exclude(number=first).count() == 1
