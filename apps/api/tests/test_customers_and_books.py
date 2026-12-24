"""The customers page, receipts and the bookkeeper's file."""
from datetime import timedelta

import pytest
from django.utils import timezone

from maehai.orders.models import Order
from maehai.payments.models import Payment
from tests.test_reports import paid_order

pytestmark = pytest.mark.django_db
JSON = "application/json"
C = "/api/admin/customers"


def cancel(c, n):
    assert c.post(f"/api/admin/orders/{n}/status", {"status": "cancelled"}, content_type=JSON).status_code == 200


def at(pid, days):
    Payment.objects.filter(pk=pid).update(confirmed_at=timezone.now() - timedelta(days=days))


@pytest.fixture
def three(place, staff_client):
    """Ann bought twice (the name changed), Bob once, Cid's only order was cancelled."""
    a1, p1 = paid_order(place, staff_client, phone="0810000001", customer_name="แอน เก่า")
    a2, p2 = paid_order(place, staff_client, phone="081-000-0001", customer_name="แอน ใหม่")
    b, p3 = paid_order(place, staff_client, phone="0810000002", customer_name="บ๊อบ", shipping_method="cargo-ubon", items=[{"sku": "naem-pork-1", "quantity": 9}])
    at(p1, 20); at(p2, 10); at(p3, 1)
    c, _ = paid_order(place, staff_client, phone="0810000003", customer_name="ซิด")
    cancel(staff_client, c)
    return {"a1": a1, "a2": a2, "b": b, "c": c}


def test_customers_are_phone_numbers_that_paid(three, staff_client):
    r = staff_client.get(C).json()
    assert r["count"] == 2 and [(x["name"], x["orders"], x["order"]) for x in r["items"]] == [("บ๊อบ", 1, three["b"]), ("แอน ใหม่", 2, three["a2"])]
    assert r["items"][1]["spent_satang"] == 41000 and r["items"][1]["phone"] == "0810000001"
    assert [x["name"] for x in staff_client.get(C, {"sort": "orders"}).json()["items"]][0] == "แอน ใหม่"
    names = lambda q: [x["name"] for x in staff_client.get(C, {"q": q}).json()["items"]]
    assert names("แอน เก่า") == ["แอน ใหม่"] and names("081-000-0002") == ["บ๊อบ"] and names("ซิด") == [] and names("ไม่มี") == []
    page = staff_client.get(C, {"limit": 1, "offset": 1}).json()
    assert page["count"] == 2 and len(page["items"]) == 1


def test_one_customer(three, staff_client, place):
    place(phone="0810000001")                                                     # not paid
    r = staff_client.get(f"{C}/{three['a1']}").json()                             # any order of hers leads to her
    assert r["orders"] == 2 and len(r["recent_orders"]) == 3 and r["favourites"][0] == {"name": "แหนมหมู", "size": r["favourites"][0]["size"], "quantity": 4}
    assert staff_client.get(f"{C}/{three['c']}").status_code == 404               # never paid for anything that stood
    assert staff_client.get(f"{C}/MH-0000-000000").status_code == 404


def test_a_forgotten_customer_is_nobody(three, staff_client):
    from maehai.orders.privacy import forget
    forget(Order.objects.get(number=three["b"]))
    assert staff_client.get(C).json()["count"] == 1 and staff_client.get(f"{C}/{three['b']}").status_code == 404


def test_who_sees_customers(as_role, seeded):
    for role, status in (("owner", 200), ("manager", 200), ("branch_manager", 403), ("sales", 403), ("warehouse", 403), ("content", 403)):
        assert as_role(role).get(C).status_code == status, role


# ---------------------------------------------------------------- receipts
def receipt(client, n):
    return client.get(f"/api/orders/{n}", {"token": Order.objects.get(number=n).public_token}).json()["receipt"]


def test_a_receipt_once_paid_and_only_with_the_shops_details(client, place, staff_client, settings):
    n, _ = paid_order(place, staff_client)
    assert receipt(client, n) is None
    settings.SHOP_LEGAL_NAME, settings.SHOP_ADDRESS = "ร้านแม่ฮาย", "อุบลราชธานี"
    assert receipt(client, n) is None                                             # the tax ID is still missing
    settings.SHOP_TAX_ID = "1234567890123"
    r = receipt(client, n)
    assert (r["seller_name"], r["seller_tax_id"], r["paid_satang"], r["method"]) == ("ร้านแม่ฮาย", "1234567890123", 20500, "promptpay")
    assert receipt(client, place().json()["number"]) is None                      # not paid
    assert "/receipt?t=" in staff_client.get(f"/api/admin/orders/{n}").json()["receipt_url"]
    cancel(staff_client, n)
    assert receipt(client, n) is None and staff_client.get(f"/api/admin/orders/{n}").json()["receipt_url"] is None


# ---------------------------------------------------------------- the bookkeeper's file
def test_every_amount_in_and_out(three, staff_client, client, place):
    today = timezone.localdate()
    r = staff_client.post(f"/api/admin/orders/{three['c']}/refund", {"amount_satang": 20500, "paid_on": today.isoformat(), "method": "transfer", "reference": "TX1"}, content_type=JSON)
    assert r.status_code == 200, r.content
    get = lambda first: staff_client.get("/api/admin/reports/ledger", {"date_from": first.isoformat(), "date_to": today.isoformat()})
    rows = get(today - timedelta(days=30)).json()
    # the refund is dated to the day it was sent, so it stands before the payments confirmed later that day
    assert sorted((x["kind"], x["order"], x["amount_satang"]) for x in rows) == sorted([
        ("received", three["a1"], 20500), ("received", three["a2"], 20500), ("received", three["b"], 66000), ("received", three["c"], 20500), ("refunded", three["c"], 20500)])
    b = next(x for x in rows if x["order"] == three["b"])
    assert (b["goods_satang"], b["shipping_satang"], b["branch"]) == (54000, 12000, "สาขาศรีณรงค์")
    assert next(x for x in rows if x["kind"] == "refunded")["reference"] == "TX1"
    text = get(today - timedelta(days=30)).content.decode()
    assert "0810000001" not in text and "บ๊อบ" not in text
    assert len(get(today).json()) == 2                                            # the cancelled order: in and out again


def test_money_that_was_too_much_or_too_little(client, place, staff_client, seeded):
    ids = []
    for received in (25500, 10000):
        o = place().json()
        pid = client.post(f"/api/payments/{o['number']}/charge?token={o['token']}").json()["id"]
        assert staff_client.post(f"/api/admin/payments/{pid}/confirm", {"received_satang": received}, content_type=JSON).status_code == 200
        ids.append(o["number"])
    day = timezone.localdate().isoformat()
    rows = {x["order"]: x for x in staff_client.get("/api/admin/reports/ledger", {"date_from": day, "date_to": day}).json()}
    assert (rows[ids[0]]["amount_satang"], rows[ids[0]]["goods_satang"]) == (25500, 20500)
    assert (rows[ids[1]]["amount_satang"], rows[ids[1]]["goods_satang"]) == (10000, 0)      # not a sale yet


def test_who_gets_the_file(as_role, staff_client):
    q = {"date_from": "2026-01-01", "date_to": "2026-01-31"}
    assert as_role("branch_manager").get("/api/admin/reports/ledger", q).status_code == 403
    assert staff_client.get("/api/admin/reports/ledger", {**q, "date_to": "2025-01-01"}).json()["code"] == "REPORT_DATES_REVERSED"
