"""Staff move an order to another day. docs/specs/back-office.md, part 7."""
from datetime import timedelta

import pytest
from django.utils import timezone

from maehai.notifications.models import Outbox
from maehai.orders.models import Order
from maehai.shipping.models import ClosedDay
from maehai.shipping.schedule import earliest_fulfillment_date, is_closed
from tests.conftest import login_as, make_staff

pytestmark = pytest.mark.django_db


def move(c, number, day):
    return c.post(f"/api/admin/orders/{number}/date", {"requested_date": day.isoformat()}, content_type="application/json")


def another_day(after):
    day = after + timedelta(days=1)
    while is_closed(day):
        day += timedelta(days=1)
    return day


def test_the_date_moves_and_the_customer_is_told(staff_client, place, client):
    o = place().json()
    Order.objects.filter(number=o["number"]).update(line_user_id="Ucustomer")
    was = earliest_fulfillment_date()
    new = another_day(was)
    r = move(staff_client, o["number"], new)
    assert r.status_code == 200, r.content
    seen = client.get(f"/api/orders/{o['number']}", {"token": o["token"]}).json()
    assert r.json()["requested_date"] == seen["requested_date"] == new.isoformat()
    event = seen["events"][-1]
    assert event["kind"] == "date" and event["data"] == {"from_date": was.isoformat(), "to_date": new.isoformat()}
    sent = Outbox.objects.get(kind="date_changed")
    assert sent.recipient == "Ucustomer" and o["number"] in sent.text
    assert move(staff_client, o["number"], new).status_code == 200                   # the same day again: nothing happens
    assert Outbox.objects.filter(kind="date_changed").count() == 1 and Order.objects.get().events.filter(kind="date").count() == 1


def test_no_line_no_message(staff_client, place):
    n = place().json()["number"]
    assert move(staff_client, n, another_day(earliest_fulfillment_date())).status_code == 200
    assert not Outbox.objects.filter(kind="date_changed").exists()


def test_only_days_the_shop_is_open(staff_client, place):
    n = place().json()["number"]
    first = earliest_fulfillment_date()
    closed = another_day(first)
    ClosedDay.objects.create(day=closed)
    sunday = first + timedelta(days=(6 - first.weekday()) % 7 or 7)
    today = timezone.localdate()
    assert [move(staff_client, n, d).json()["code"] for d in (closed, sunday, today - timedelta(days=1))] == ["SHOP_CLOSED_THAT_DAY", "SHOP_CLOSED_THAT_DAY", "DATE_PAST"]
    assert Order.objects.get().requested_date == first
    if not is_closed(today):
        assert move(staff_client, n, today).status_code == 200                        # the cut-off is for customers


def test_an_order_leaves_the_list_of_its_closed_day(staff_client, place):
    n = place().json()["number"]
    ClosedDay.objects.create(day=earliest_fulfillment_date())
    listed = lambda: staff_client.get("/api/admin/closed-days").json()[0]["orders"]
    assert listed() == [n]
    assert move(staff_client, n, earliest_fulfillment_date()).status_code == 200 and listed() == []


@pytest.mark.parametrize(("status", "code"), [("pending_quote", 200), ("paid", 200), ("packing", 200), ("shipped", 409), ("done", 409), ("cancelled", 409)])
def test_until_the_goods_are_gone(staff_client, place, status, code):
    n = place().json()["number"]
    Order.objects.update(status=status)
    assert move(staff_client, n, another_day(earliest_fulfillment_date())).status_code == code


def test_only_orders_of_their_own_branch(place, seeded, as_role):
    from maehai.inventory.models import Branch
    n, new = place().json()["number"], another_day(earliest_fulfillment_date())
    make_staff("mgr", "branch_manager").staff_profile.branches.set([Branch.objects.get(code="changsanit")])
    assert move(login_as("mgr"), n, new).status_code == 404
    assert move(as_role("content"), n, new).status_code == 403
    assert move(as_role("sales"), n, new).status_code == 200
