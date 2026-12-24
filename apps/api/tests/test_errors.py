"""Every refusal looks the same, whoever raises it: {"code", "detail", "params"} (core/errors.py)."""
from decimal import Decimal
from importlib import import_module

import pytest

from maehai.core.errors import Message
from tests.warehouse import PEPPER

JSON = "application/json"


def test_a_message_keeps_its_values_and_reads_well_in_english():
    m = Message("X", "{name}: {quantity} left at {places}")(name="Naem", quantity=Decimal("2.500"), places=[{"branch": "A", "quantity": 1}])
    assert m.as_dict() == {"code": "X", "detail": "Naem: 2.5 left at A 1", "params": {"name": "Naem", "quantity": "2.5", "places": [{"branch": "A", "quantity": 1}]}}


@pytest.mark.django_db
@pytest.mark.parametrize(("method", "url", "body", "status", "code"), [
    ("get", "/api/admin/orders", None, 401, "UNAUTHORIZED"),
    ("get", "/api/catalog/products/nope", None, 404, "NOT_FOUND"),
    ("post", "/api/orders", {"items": "x"}, 422, "INVALID_INPUT"),
    ("post", "/api/auth/login", {"username": "x", "password": "y"}, 401, "WRONG_LOGIN"),
])
def test_refusals_from_outside_our_code_have_a_code_too(client, method, url, body, status, code):
    r = getattr(client, method)(url, *([body] if body else []), content_type=JSON)
    assert r.status_code == status and r.json()["code"] == code and r.json()["detail"].isascii() and "params" in r.json()


def test_old_thai_order_events_become_data():
    facts = import_module("maehai.orders.migrations.0012_event_facts").facts
    where = {"สาขาแจ้งสนิท": "changsanit"}
    assert facts("fee_quoted", "ค่าจัดส่ง ฿1,250.50 (แก้ไข)", where) == ({"amount_satang": 125050, "changed": True}, "")
    assert facts("status", "ยกเลิก: หมดเวลาชำระเงิน 24 ชั่วโมง", where) == ({"to": "cancelled", "reason": "unpaid", "minutes": 1440}, "")
    assert facts("status", "จัดส่งแล้ว: UB-777", where) == ({"to": "shipped"}, "UB-777")
    assert facts("status", "ชำระแล้ว: ยืนยันการชำระเงิน", where) == ({"to": "paid"}, "")
    assert facts("branch", "จัดจากสาขา สาขาแจ้งสนิท", where) == ({"branch": "changsanit", "name": "สาขาแจ้งสนิท"}, "")
    assert facts("created", "2 รายการ ฿205.00", where) == ({"lines": 2, "subtotal_satang": 20500}, "")
    assert facts("status", "something a person wrote", where) is None        # left as it was


@pytest.mark.django_db
def test_an_expired_order_says_why_and_keeps_its_tracking_box_empty(place, seeded):
    from datetime import timedelta
    from io import StringIO

    from django.core.management import call_command
    from django.utils import timezone

    from maehai.orders.models import Order

    n = place(items=[{"sku": PEPPER, "quantity": 1}]).json()["number"]
    Order.objects.update(created_at=timezone.now() - timedelta(hours=2))
    call_command("expire_unpaid_orders", stdout=StringIO())
    o = Order.objects.get(number=n)
    assert o.tracking_ref == "" and o.events.last().data == {"to": "cancelled", "reason": "unpaid", "minutes": 60}
