"""The overview page. What each figure means: docs/specs/dashboard.md, part 6."""
import json
from datetime import date, datetime, time, timedelta
from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image

from maehai.catalog.models import ProductVariant
from maehai.inventory.models import Branch, StockMovement
from maehai.orders.models import Order, OrderItem
from maehai.payments.models import Payment
from tests.conftest import login_as, make_staff

pytestmark = pytest.mark.django_db
NAEM_PRICE = 6000


def paid_order(place, staff_client, **over):
    """Place an order and confirm payment the way staff would. Returns the order number."""
    from django.test import Client

    o = place(**over).json()
    c = Client()
    tok = f"token={o['token']}"
    if o["status"] == "pending_quote":
        staff_client.post(f"/api/admin/orders/{o['number']}/fee", {"fee_satang": 12000}, content_type="application/json")
    pid = c.post(f"/api/payments/{o['number']}/charge?{tok}").json()["id"]
    staff_client.post(f"/api/admin/payments/{pid}/confirm", content_type="application/json")
    return o["number"], pid


URL = "/api/admin/reports/overview"
NOON = datetime.combine(timezone.localdate(), time(12), timezone.get_default_timezone())


@pytest.fixture
def noon(monkeypatch):
    """It is 12:00 today, so "earlier today" and "later yesterday" exist whenever the tests run."""
    monkeypatch.setattr("maehai.reports.api.timezone.now", lambda: NOON)
    return NOON


def sold_at(pid, when):
    Payment.objects.filter(pk=pid).update(confirmed_at=when)


def get(c, **params):
    r = c.get(URL, params)
    assert r.status_code == 200, r.content
    return r.json()


def adds_up(r):
    """Every table and the chart are the same money, cut another way."""
    for now, chart in (("current", r["chart"]["current"]), ("previous", r["chart"]["previous"])):
        if r[now] is None:
            assert chart is None
            continue
        total, orders = r[now]["revenue_satang"], r[now]["paid_orders"]
        assert r[now]["goods_satang"] + r[now]["shipping_satang"] == total == sum(p["revenue_satang"] for p in chart)
        for table in ("by_branch", "by_channel", "by_shipping", "by_payment"):
            assert (sum(x[now]["revenue_satang"] for x in r[table]), sum(x[now]["orders"] for x in r[table])) == (total, orders), (table, now)


def test_requires_staff(client, seeded):
    assert client.get(URL).status_code == 401


def test_empty_shop_returns_zeroes_and_nothing_to_compare_with(staff_client, seeded):
    r = get(staff_client)
    assert not any(r["current"].values()) and r["previous"] is None and r["compare_has_data"] is False and r["first_sale_at"] is None
    assert len(r["chart"]["current"]) == 7 and r["chart"]["unit"] == "day"
    assert r["products"] == {"best": [], "up": [], "down": []} and r["by_channel"] == []
    assert {b["code"] for b in r["by_branch"]} == {"srinarong", "changsanit", "bungwai"}


def test_revenue_counts_only_confirmed_payments(staff_client, place):
    paid_order(place, staff_client)                                 # 205.00, pickup
    paid_order(place, staff_client, shipping_method="cargo-ubon")   # 205.00 + 120.00 delivery
    place()                                                         # unpaid: must not count
    r = get(staff_client)
    c = r["current"]
    assert (c["revenue_satang"], c["goods_satang"], c["shipping_satang"]) == (53000, 41000, 12000)
    assert c["paid_orders"] == 2 and c["avg_order_satang"] == 26500 and c["orders_created"] == 3
    assert r["chart"]["current"][-1]["revenue_satang"] == 53000      # today is the last point
    adds_up(r)


def test_tables(staff_client, place):
    paid_order(place, staff_client, shipping_method="pickup-changsanit")
    paid_order(place, staff_client, shipping_method="cargo-ubon")
    r = get(staff_client)
    assert {t["name"]: t["current"] for t in r["products"]["best"]} == {
        "แหนมหมู": {"quantity": 4, "goods_satang": 4 * NAEM_PRICE}, "หมูยอพริกไทยดำ": {"quantity": 2, "goods_satang": 41000 - 4 * NAEM_PRICE}}
    assert [(s["name"], s["current"]["revenue_satang"]) for s in r["by_shipping"]] == [("สหฯอุบลคาร์โก้", 32500), ("รับที่ร้าน สาขาแจ้งสนิท", 20500)]
    assert [(b["code"], b["is_central"], b["current"]["revenue_satang"], b["current"]["pickup_satang"]) for b in r["by_branch"]] == [
        ("srinarong", True, 32500, 0), ("changsanit", False, 20500, 20500), ("bungwai", False, 0, 0)]
    assert [(p["key"], p["name"]) for p in r["by_payment"]] == [("promptpay", None)]
    assert [(p["key"], p["current"]["orders"]) for p in r["by_channel"]] == [("online", 2)]
    adds_up(r)


def test_yesterday_counts_only_up_to_this_time_of_day(staff_client, place, noon):
    day = timedelta(days=1)
    for when in (noon - timedelta(minutes=1), noon - day - timedelta(minutes=1), noon - day + timedelta(minutes=1)):
        sold_at(paid_order(place, staff_client)[1], when)
    r = get(staff_client, period="today")
    assert (r["current"]["paid_orders"], r["previous"]["paid_orders"]) == (1, 1) and r["compared_with"]["until"] is not None
    assert r["chart"]["unit"] == "hour" and r["chart"]["current"][11]["revenue_satang"] == 20500
    adds_up(r)
    whole = get(staff_client, period="yesterday", compare="none")
    assert whole["current"]["paid_orders"] == 2 and whole["previous"] is None and whole["compared_with"] is None
    assert len(whole["chart"]["current"]) == 24


def test_what_went_up_and_down(staff_client, place, noon):
    pepper = lambda n: [{"sku": "moo-yo-black-pepper-2", "quantity": n}]
    naem = lambda n: [{"sku": "naem-pork-1", "quantity": n}]
    for items, ago in ((pepper(5), 1), (naem(1), 1), (pepper(2), 9), (naem(4), 9)):
        sold_at(paid_order(place, staff_client, items=items)[1], noon - timedelta(days=ago))
    r = get(staff_client)
    pick = lambda rows: [(x["name"], x["current"]["quantity"], x["previous"]["quantity"]) for x in rows]
    assert pick(r["products"]["up"]) == [("หมูยอพริกไทยดำ", 5, 2)] and pick(r["products"]["down"]) == [("แหนมหมู", 1, 4)]
    adds_up(r)
    gone = get(staff_client, period="today")["products"]                 # sold in neither
    assert gone == {"best": [], "up": [], "down": []}


def test_long_periods_are_shown_by_week(staff_client, place, noon):
    for ago in (0, 3, 40, 90, 190):
        sold_at(paid_order(place, staff_client)[1], noon - timedelta(days=ago, minutes=1))
    first = (noon - timedelta(days=99)).date()
    r = get(staff_client, period="custom", date_from=first.isoformat(), date_to=noon.date().isoformat())
    points = r["chart"]["current"]
    assert r["chart"]["unit"] == "week" and points[0]["first"] == first.isoformat() and points[-1]["last"] == noon.date().isoformat()
    assert all(date.fromisoformat(p["first"]).weekday() == 0 for p in points[1:])
    assert (r["current"]["paid_orders"], r["previous"]["paid_orders"]) == (4, 1)
    adds_up(r)


def test_new_and_returning_customers(staff_client, place, noon):
    def buy(phone, ago, **over):
        n, pid = paid_order(place, staff_client, phone=phone, **over)
        sold_at(pid, noon - timedelta(days=ago, minutes=1))
        return n
    buy("0810000001", 9); buy("0810000001", 1)                                       # came back
    buy("0810000002", 2); buy("0810000002", 1)                                       # new, twice
    n = buy("0810000003", 9); buy("0810000003", 1)                                   # the first order was cancelled: new
    staff_client.post(f"/api/admin/orders/{n}/status", {"status": "cancelled"}, content_type="application/json")
    buy("0810000004", 9, shipping_method="pickup-changsanit"); buy("0810000004", 1)  # known at another branch: not new
    r = get(staff_client)
    assert (r["current"]["new_customers"], r["current"]["returning_customers"]) == (2, 2)
    one = get(staff_client, branch="srinarong")
    assert (one["current"]["new_customers"], one["current"]["returning_customers"]) == (2, 2)
    assert "081000000" not in json.dumps(r)


def test_discounts_and_what_went_wrong(staff_client, place, stocked):
    start = (timezone.now() - timedelta(hours=1)).isoformat()
    made = staff_client.post("/api/admin/coupons", {"code": "TEN", "name": "x", "kind": "amount", "value": 1000, "starts_at": start}, content_type="application/json")
    assert made.status_code == 201, made.content
    n, _ = paid_order(place, staff_client, coupon_code="TEN")
    OrderItem.objects.filter(order__number=n, sku="naem-pork-1").update(list_price_satang=NAEM_PRICE + 500)
    unpaid = place().json()["number"]
    staff_client.post(f"/api/admin/orders/{unpaid}/status", {"status": "cancelled"}, content_type="application/json")
    variant, branch = ProductVariant.objects.get(sku="naem-pork-1"), Branch.objects.get(code="changsanit")
    move = lambda delta, reason, value=None: StockMovement.objects.create(branch=branch, variant=variant, delta=delta, on_hand_after=1, reason=reason, value_satang=value, actor="x")
    move(-2, "waste", 9000); move(-3, "waste"); move(-4, "counter_sale"); move(-1, "count", 7000)
    r = get(staff_client)
    c = r["current"]
    assert c["revenue_satang"] == c["goods_satang"] == 19500
    assert (c["promotion_discount_satang"], c["coupon_discount_satang"], c["discount_satang"]) == (1000, 1000, 2000)
    assert (c["orders_created"], c["cancelled_unpaid_orders"], c["cancelled_paid_orders"]) == (2, 1, 0)
    assert (c["waste_satang"], c["waste_units_without_value"], c["counter_units"]) == (9000, 3, 4)
    adds_up(r)
    assert get(staff_client, branch="srinarong")["current"]["waste_satang"] == 0


def test_a_branch_manager_sees_one_branch_in_every_figure(staff_client, place, noon):
    for method, phone, ago in (("pickup-srinarong", "0810000001", 1), ("pickup-srinarong", "0810000002", 9), ("pickup-changsanit", "0810000003", 1), ("pickup-changsanit", "0810000004", 9)):
        sold_at(paid_order(place, staff_client, shipping_method=method, phone=phone)[1], noon - timedelta(days=ago, minutes=1))
    n, _ = paid_order(place, staff_client)
    staff_client.post(f"/api/admin/orders/{n}/status", {"status": "cancelled"}, content_type="application/json")
    central, store = Branch.objects.get(code="srinarong"), Branch.objects.get(code="changsanit")
    StockMovement.objects.create(branch=central, variant=ProductVariant.objects.first(), delta=-1, on_hand_after=1, reason="waste", value_satang=5000, actor="x")
    Order.objects.update(created_at=noon - timedelta(hours=1))
    Payment.objects.filter(order__number=n).update(confirmed_at=noon - timedelta(hours=1))
    StockMovement.objects.update(created_at=noon - timedelta(hours=1))
    make_staff("mgr", "branch_manager").staff_profile.branches.set([store])
    mgr = login_as("mgr")

    r = get(mgr)
    assert r["all_branches"] is False and [b["code"] for b in r["branches"]] == [b["code"] for b in r["by_branch"]] == ["changsanit"]
    for part in ("current", "previous"):
        assert (r[part]["revenue_satang"], r[part]["paid_orders"], r[part]["new_customers"]) == (20500, 1, 1)
    assert r["current"]["orders_created"] == 2 and r["current"]["waste_satang"] == r["current"]["cancelled_paid_orders"] == 0
    assert r["refunds_due"] == {"orders": 0, "amount_satang": 0}
    assert sum(p["current"]["quantity"] for p in r["products"]["best"]) == 3 and len(r["by_shipping"]) == 1
    adds_up(r)
    assert get(mgr, branch="changsanit")["current"] == r["current"] == get(staff_client, branch="changsanit")["current"]
    denied = mgr.get(URL, {"branch": "srinarong"})
    assert denied.status_code == 403 and denied.json()["code"] == "NOT_YOUR_BRANCH"
    assert mgr.get("/api/admin/reports/campaigns").status_code == 403
    whole = get(staff_client)
    assert whole["refunds_due"]["orders"] == whole["current"]["cancelled_paid_orders"] == 1 and whole["current"]["waste_satang"] == 5000


def test_a_branch_manager_without_a_branch_sees_nothing(place, staff_client, as_role):
    paid_order(place, staff_client)
    r = get(as_role("branch_manager"))
    assert r["branches"] == [] and not any(r["current"].values()) and r["by_branch"] == []


def test_orders_without_a_branch_and_closed_branches_still_count(staff_client, place):
    a, _ = paid_order(place, staff_client)
    paid_order(place, staff_client, shipping_method="pickup-changsanit")
    Order.objects.filter(number=a).update(fulfillment_branch=None)
    Branch.objects.filter(code__in=["changsanit", "bungwai"]).update(is_active=False)
    r = get(staff_client)
    assert [(b["code"], b["current"]["orders"]) for b in r["by_branch"]] == [("changsanit", 1), ("srinarong", 0), (None, 1)]
    assert get(staff_client, branch="changsanit")["current"]["paid_orders"] == 1
    adds_up(r)


def test_what_cannot_be_asked(staff_client, seeded):
    assert staff_client.get(URL, {"period": "custom"}).json()["code"] == "REPORT_DATES_MISSING"
    assert staff_client.get(URL, {"period": "someday"}).status_code == 422
    assert staff_client.get(URL, {"branch": "nowhere"}).status_code == 404


def test_todo_slips(staff_client, place, client):
    o = place().json()
    client.post(f"/api/payments/{o['number']}/charge?token={o['token']}")
    buf = BytesIO(); Image.new("RGB", (2, 2)).save(buf, "PNG")
    client.post(f"/api/payments/{o['number']}/slip?token={o['token']}", {"slip": SimpleUploadedFile("s.png", buf.getvalue(), content_type="image/png")})
    assert staff_client.get("/api/admin/reports/todo").json()["slips_to_check"] == 1
