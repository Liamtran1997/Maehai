"""Days the shop is closed, chosen in the back office. docs/specs/back-office.md, part 7."""
from datetime import date, datetime, timedelta
from importlib import import_module

import pytest
from django.apps import apps
from django.utils import timezone

from maehai.core.models import AuditLog
from maehai.orders.models import Order
from maehai.shipping.models import ClosedDay
from maehai.shipping.schedule import earliest_fulfillment_date

pytestmark = pytest.mark.django_db
URL = "/api/admin/closed-days"


def close(c, first, last=None, note=""):
    return c.post(URL, {"first": first.isoformat(), "last": (last or first).isoformat(), "note": note}, content_type="application/json")


def test_new_year(staff_client, seeded, monkeypatch):
    """The case that started this: an order on the morning of 31 December could be promised for 1 January."""
    now = datetime(2026, 12, 31, 9, tzinfo=timezone.get_default_timezone())
    assert earliest_fulfillment_date(now) == date(2027, 1, 1)
    for i in (1, 2):
        ClosedDay.objects.create(day=date(2027, 1, i))
    assert earliest_fulfillment_date(now) == date(2027, 1, 4)                     # 3 January is a Sunday


def test_a_closed_day_cannot_be_chosen_by_customers_or_staff(staff_client, place, client, order_payload):
    first = earliest_fulfillment_date()
    promised = place().json()["number"]
    r = close(staff_client, first, first + timedelta(days=1), " ปีใหม่ ")
    assert r.status_code == 200, r.content
    assert [(d["day"], d["note"]) for d in r.json()] == [((first + timedelta(days=i)).isoformat(), "ปีใหม่") for i in (0, 1)]
    assert r.json()[0]["orders"] == [promised]                                    # somebody has to call this customer
    new_first = earliest_fulfillment_date()
    assert new_first > first + timedelta(days=1)
    assert client.get("/api/shipping/schedule").json()["earliest_date"] == new_first.isoformat()
    assert place(requested_date=first.isoformat()).json()["code"] == "DATE_TOO_SOON"

    later = new_first + timedelta(days=1)
    while later.weekday() == 6:
        later += timedelta(days=1)
    close(staff_client, later)
    assert client.get("/api/shipping/schedule").json()["closed_dates"] == [later.isoformat()]
    assert staff_client.get("/api/admin/order-options").json()["closed_dates"] == [later.isoformat()]
    assert place(requested_date=later.isoformat()).json()["code"] == "SHOP_CLOSED_THAT_DAY"
    assert staff_client.delete(f"{URL}/{later.isoformat()}").status_code == 200
    assert place(requested_date=later.isoformat()).status_code == 201


def test_orders_that_are_gone_need_no_call(staff_client, place):
    first = earliest_fulfillment_date()
    for status in ("shipped", "done", "cancelled"):
        Order.objects.filter(number=place().json()["number"]).update(status=status)
    assert close(staff_client, first).json()[0]["orders"] == []


def test_closing_again_changes_the_note_and_past_days_are_not_listed(staff_client):
    today = timezone.localdate()
    ClosedDay.objects.create(day=today - timedelta(days=1))
    close(staff_client, today, note="a")
    assert [d["note"] for d in close(staff_client, today, note="b").json()] == ["b"]
    assert staff_client.delete(f"{URL}/{(today - timedelta(days=1)).isoformat()}").status_code == 404
    assert staff_client.delete(f"{URL}/{today.isoformat()}").json() == []
    log = list(AuditLog.objects.order_by("id").values_list("action", "data", "detail"))
    assert [x[0] for x in log] == ["shop.close_days", "shop.close_days", "shop.open_day"]
    assert log[1][1:] == ({"first": today.isoformat(), "last": today.isoformat()}, "b")


@pytest.mark.parametrize(("first", "last", "code"), [(2, 1, "CLOSED_DAYS_REVERSED"), (-1, 1, "CLOSED_DAYS_PAST"), (1, 32, "CLOSED_DAYS_TOO_MANY")])
def test_what_cannot_be_closed(staff_client, first, last, code):
    today = timezone.localdate()
    r = close(staff_client, today + timedelta(days=first), today + timedelta(days=last))
    assert r.status_code == 422 and r.json()["code"] == code and not ClosedDay.objects.exists()


def test_owner_and_manager_choose_the_days(as_role):
    for role, status in (("owner", 200), ("manager", 200), ("branch_manager", 403), ("sales", 403), ("warehouse", 403), ("content", 403)):
        assert as_role(role).get(URL).status_code == status, role


def test_the_days_set_on_the_server_are_kept(settings, capsys):
    settings.NON_WORKING_DATES = ["2027-01-01", " 2027-04-13", "13/04/2027"]
    move = import_module("maehai.shipping.migrations.0005_closed_days").from_settings
    move(apps, None)
    move(apps, None)
    assert [str(d) for d in ClosedDay.objects.all()] == ["2027-01-01", "2027-04-13"]
    assert "13/04/2027" in capsys.readouterr().out
