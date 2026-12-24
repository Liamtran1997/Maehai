"""Expiry dates follow the goods. docs/specs/inventory.md, part 13."""
from datetime import timedelta
from io import StringIO

import pytest
from django.core.management import call_command
from django.db.models import Sum
from django.utils import timezone

from maehai.catalog.models import Product, ProductVariant
from maehai.inventory.models import Branch, Source, StockLevel, StockLot
from maehai.notifications.models import Outbox
from tests.conftest import login_as, make_staff
from tests.warehouse import CENTRAL, NAEM, PEPPER, stock_in

pytestmark = pytest.mark.django_db
JSON = "application/json"
INV = "/api/admin/inventory"
STORE = "changsanit"
day = lambda n: timezone.localdate() + timedelta(days=n)


def post(c, path, body):
    return c.post(f"{INV}{path}", body, content_type=JSON)


def receive(c, qty, expires, sku=NAEM):
    src = Source.objects.get_or_create(name="ครัว", defaults={"kind": "made"})[0]
    return post(c, "/documents/receipts", {"source_id": src.id, "lines": [{"sku": sku, "quantity": qty, "expires_on": expires and expires.isoformat()}]})


def lots(branch=CENTRAL, sku=NAEM):
    """{days from today: units}, and the lots never add up to more than the stock."""
    level = StockLevel.objects.get(branch__code=branch, variant__sku=sku)
    qs = StockLot.objects.filter(branch__code=branch, variant__sku=sku, quantity__gt=0)
    assert (qs.aggregate(s=Sum("quantity"))["s"] or 0) <= level.on_hand
    return {(x.expires_on - timezone.localdate()).days: x.quantity for x in qs.order_by("expires_on")}


def pass_days(n):
    """Time goes by: every date comes n days closer."""
    for lot in StockLot.objects.order_by("expires_on"):
        StockLot.objects.filter(pk=lot.pk).update(expires_on=lot.expires_on - timedelta(days=n))
    call_command("check_expiry", stdout=StringIO())


@pytest.fixture
def shop(seeded, staff_client):
    ProductVariant.objects.filter(sku__in=[PEPPER, NAEM]).update(track_stock=True)
    Product.objects.filter(variants__sku=NAEM).update(shelf_life_days=7)
    return staff_client


def test_only_goods_with_a_shelf_life_need_a_date(shop):
    r = receive(shop, 5, None)
    assert r.status_code == 422 and r.json()["code"] == "EXPIRY_NEEDED"
    assert receive(shop, 5, day(-1)).json()["code"] == "EXPIRY_PAST"
    assert not StockLevel.objects.filter(variant__sku=NAEM, on_hand__gt=0).exists()
    assert receive(shop, 5, None, sku=PEPPER).status_code == 201 and not StockLot.objects.exists()
    r = receive(shop, 5, day(0))
    assert r.status_code == 201 and r.json()["lines"][0]["expires_on"] == day(0).isoformat() and lots() == {0: 5}


def sell(place, client_staff, qty):
    o = place(items=[{"sku": NAEM, "quantity": qty}]).json()
    from maehai.orders.models import Order
    Order.objects.filter(number=o["number"]).update(status="packing")
    assert client_staff.post(f"/api/admin/orders/{o['number']}/status", {"status": "done"}, content_type=JSON).status_code == 200


def test_what_leaves_is_the_undated_then_the_soonest(shop, place):
    Product.objects.filter(variants__sku=NAEM).update(shelf_life_days=None)
    stock_in(shop, CENTRAL, NAEM, 3)                                       # here before anybody typed dates
    receive(shop, 4, day(6)); receive(shop, 4, day(2))
    assert lots() == {2: 4, 6: 4}
    sell(place, shop, 2)
    assert lots() == {2: 4, 6: 4}
    sell(place, shop, 3)                                                   # 1 undated, then 2 of the soonest
    assert lots() == {2: 2, 6: 4}


def transfer(c, qty):
    r = post(c, "/documents/transfers", {"to_branch": STORE, "vehicle": "x", "lines": [{"sku": NAEM, "quantity": qty}]})
    assert r.status_code == 201, r.content
    return r.json()


def confirm(c, doc, received, **answer):
    ids = c.get(f"{INV}/documents/{doc['number']}").json()["lines"]
    r = post(c, f"/documents/{doc['number']}/receive", {"substitute_reason": "x", "lines": [{"line_id": ids[0]["id"], "received": received, **answer}]})
    assert r.status_code == 200, r.content
    return r.json()


def test_dates_travel_with_the_goods_and_come_back(shop):
    receive(shop, 4, day(2)); receive(shop, 4, day(6))
    doc = transfer(shop, 6)
    assert lots() == {6: 2}                                                # the rest is on the truck
    confirm(shop, doc, 5, reason="damaged")
    assert lots(STORE) == {2: 4, 6: 1}
    back = shop.get(f"{INV}/documents?kind=return").json()[0]
    line = shop.get(f"{INV}/documents/{back['number']}").json()["lines"][0]["id"]
    r = post(shop, f"/documents/{back['number']}/receive-return", {"substitute_reason": "x", "lines": [{"line_id": line, "restock": 1, "discard": 0}]})
    assert r.status_code == 200, r.content
    assert lots() == {6: 3}


def test_a_cancelled_transfer_puts_the_dates_back(shop):
    receive(shop, 4, day(2))
    doc = transfer(shop, 3)
    assert post(shop, f"/documents/{doc['number']}/cancel", {"reason": "x"}).status_code == 200 and lots() == {2: 4}


def test_expired_goods_are_not_sold_online_nor_sent_out(shop, place, client):
    receive(shop, 3, day(1)); receive(shop, 2, day(9))
    pass_days(1)
    assert StockLevel.objects.get(branch__code=CENTRAL, variant__sku=NAEM).expired == 0      # today is still good
    pass_days(1)
    level = StockLevel.objects.get(branch__code=CENTRAL, variant__sku=NAEM)
    assert (level.on_hand, level.expired, level.online_available(0)) == (5, 3, 2)
    r = place(items=[{"sku": NAEM, "quantity": 3}])
    assert r.status_code == 409 and "2" in str(r.json()["params"])
    assert place(items=[{"sku": NAEM, "quantity": 2}]).status_code == 201
    r = post(shop, "/documents/transfers", {"to_branch": STORE, "vehicle": "x", "lines": [{"sku": NAEM, "quantity": 1}]})
    assert r.json()["code"] == "NOT_ENOUGH_TO_SEND"


def test_writing_off_clears_the_expired_first(shop):
    receive(shop, 3, day(0)); receive(shop, 2, day(9)); pass_days(1)
    (row, *_) = shop.get(f"{INV}/expiring").json()
    assert (row["branch"], row["quantity"], row["can_write_off"], row["expired"]) == (CENTRAL, 3, 3, True)
    r = post(shop, "/adjust", {"branch": CENTRAL, "sku": NAEM, "reason": "waste", "waste_kind": "expired", "quantity": 3})
    assert r.status_code == 200, r.content
    assert lots() == {8: 2} and StockLevel.objects.get(branch__code=CENTRAL, variant__sku=NAEM).expired == 0


def test_branches_are_told_once(shop, settings):
    settings.LINE_STAFF_IDS = ["Cstaff"]
    receive(shop, 3, day(5)); receive(shop, 1, day(9))
    call_command("check_expiry", stdout=StringIO())
    told = Outbox.objects.filter(kind="expiring")
    assert not told.exists()
    pass_days(3); pass_days(0)
    assert told.count() == 1 and "3 ชิ้น" in told.get().text
    assert shop.get("/api/admin/reports/todo").json()["expiring"] == 1


def test_a_branch_sees_its_own_dates(shop):
    receive(shop, 4, day(2))
    confirm(shop, transfer(shop, 1), 1)
    make_staff("mgr", "branch_manager").staff_profile.branches.set([Branch.objects.get(code=STORE)])
    assert [(r["branch"], r["quantity"]) for r in login_as("mgr").get(f"{INV}/expiring").json()] == [(STORE, 1)]
    assert len(shop.get(f"{INV}/expiring").json()) == 2 and shop.get(f"{INV}/expiring?days=1").json() == []
