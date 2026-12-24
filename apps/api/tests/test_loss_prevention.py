"""Phase 0 of docs/specs/loss-prevention.md. The numbers in the names are its acceptance criteria (part 8)."""
from datetime import timedelta

import pytest
from django.core.management import call_command
from django.utils import timezone

from maehai.catalog.models import Product, ProductVariant
from maehai.core.models import AuditLog
from maehai.inventory import limits
from maehai.inventory.models import Branch, Material, StockLevel, StockMovement
from tests.conftest import login_as, make_staff
from tests.test_reports import paid_order
from tests.warehouse import NAEM, PEPPER, stock_in

pytestmark = pytest.mark.django_db
JSON = "application/json"
INV = "/api/admin/inventory"
CENTRAL, STORE = "srinarong", "changsanit"


def post(c, url, body=None):
    return c.post(url, body or {}, content_type=JSON)


def worker(name, role="warehouse", branch=CENTRAL):
    u = make_staff(name, role)
    if role not in ("owner", "manager"):
        u.staff_profile.branches.set(Branch.objects.filter(code=branch))
    return login_as(name)


def on_hand(sku=PEPPER, branch=CENTRAL):
    return StockLevel.objects.get(branch__code=branch, variant__sku=sku).on_hand


def waste(c, qty, sku=PEPPER, branch=CENTRAL, **over):
    return post(c, f"{INV}/adjust", {"branch": branch, "sku": sku, "reason": "waste", "waste_kind": "expired", "quantity": qty, **over})


def count(c, diff, sku=PEPPER, branch=CENTRAL):
    """Counts one item and finds `diff` more (or less) than the system has. Returns the submitted slip."""
    doc = post(c, f"{INV}/counts", {"branch": branch, "skus": [sku]})
    assert doc.status_code == 201, doc.content
    doc = doc.json()
    assert [ln["sku"] for ln in doc["lines"]] == [sku]
    c.put(f"{INV}/counts/{doc['number']}/lines", {"lines": [{"line_id": doc["lines"][0]["id"], "counted": str(on_hand(sku, branch) + diff)}]}, content_type=JSON)
    r = post(c, f"{INV}/counts/{doc['number']}/submit")
    assert r.status_code == 200, r.content
    return r.json()


@pytest.fixture
def shelf(stocked):
    """100 pepper (85 baht) at the central warehouse, 5 naem (60 baht) at both places."""
    stock_in(stocked, CENTRAL, PEPPER, 95)
    ProductVariant.objects.filter(sku=PEPPER).update(price_satang=8500)
    ProductVariant.objects.filter(sku=NAEM).update(price_satang=6000)
    return stocked


# ---------- 1-6: the daily limit ----------
def test_1_stock_is_only_corrected_through_a_count(shelf):
    kho = worker("kho")
    r = post(kho, f"{INV}/adjust", {"branch": CENTRAL, "sku": PEPPER, "reason": "count", "quantity": 5})
    assert r.status_code == 422 and r.json()["code"] == "USE_A_COUNT" and on_hand() == 100
    assert count(kho, -95)["status"] == "pending_approval" and on_hand() == 100


def test_2_small_counts_add_up_over_the_day_and_start_again_tomorrow(shelf):
    kho = worker("kho")
    assert [count(kho, -2)["status"] for _ in range(3)] == ["posted", "pending_approval", "pending_approval"]
    assert on_hand() == 98
    StockMovement.objects.filter(reason="count").update(created_at=timezone.now() - timedelta(days=1))
    assert count(kho, -2)["status"] == "posted"


def test_2b_the_day_turns_at_midnight_in_thailand(shelf, monkeypatch):
    kho = worker("kho")
    assert count(kho, -3)["status"] == "posted"                      # 255 of 300
    midnight = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
    StockMovement.objects.filter(reason="count").update(created_at=midnight - timedelta(seconds=1))
    assert limits.used_satang(Branch.objects.get(code=CENTRAL)) == 0
    StockMovement.objects.filter(reason="count").update(created_at=midnight)
    assert limits.used_satang(Branch.objects.get(code=CENTRAL)) == 25500


def test_3_people_share_the_limit_but_branches_do_not(shelf):
    a, b, store = worker("kho-a"), worker("kho-b"), worker("mgr", "branch_manager", STORE)
    assert waste(a, 2).status_code == 200                            # 170
    assert count(b, 1)["status"] == "posted"                         # 255: finding more counts too
    assert waste(b, 1).status_code == 403                            # 340
    assert waste(store, 5, NAEM, STORE).status_code == 200           # another branch: 300, exactly the limit


def test_4_waste_needs_a_reason_and_a_manager_above_the_limit(shelf):
    kho, boss = worker("kho"), worker("boss", "manager")
    assert waste(kho, 1, waste_kind="").status_code == 422
    assert waste(kho, 1, waste_kind="nonsense").status_code == 422
    assert waste(kho, 1, waste_kind="other").status_code == 422      # "other" must be explained
    assert waste(kho, 1, waste_kind="other", note="ตกพื้น").status_code == 200
    r = waste(kho, 50)
    assert r.status_code == 403 and r.json()["code"] == "OVER_LIMIT" and on_hand() == 99
    assert waste(boss, 50).status_code == 200 and on_hand() == 49
    assert AuditLog.objects.filter(action="inventory.waste_over_limit", actor="boss").count() == 1
    assert waste(kho, 1).status_code == 200                          # what the manager did does not use up the limit
    mv = kho.get(f"{INV}/movements", {"sku": PEPPER, "limit": 1}).json()[0]
    assert mv["waste_kind"] == "expired"


def test_6_nobody_but_the_owner_approves_their_own_count(shelf):
    boss, other = worker("boss", "manager"), worker("boss-2", "manager")
    doc = count(boss, -40)
    url = f"{INV}/counts/{doc['number']}/approve"
    assert doc["status"] == "pending_approval" and post(boss, url).status_code == 403 and on_hand() == 100
    assert post(other, url).status_code == 200 and on_hand() == 60
    mine = count(shelf, -40)                                         # the owner
    assert post(shelf, f"{INV}/counts/{mine['number']}/approve").status_code == 200 and on_hand() == 20


def test_6b_a_manager_cannot_split_a_loss_into_small_counts(shelf):
    boss = worker("boss", "manager")
    assert [count(boss, -3)["status"] for _ in range(2)] == ["posted", "pending_approval"]


def test_the_counter_never_sees_what_the_system_has(shelf):
    kho = worker("kho")
    doc = post(kho, f"{INV}/counts", {"branch": CENTRAL, "skus": [PEPPER]}).json()
    assert doc["lines"][0]["expected"] is None and doc["lines"][0]["sent"] == "0"


def test_materials_keep_a_limit_in_units_that_adds_up(shelf):
    kho = worker("kho")
    Material.objects.create(code="salt", name="เกลือ", kind="material", unit="กก.")
    src = post(shelf, f"{INV}/sources", {"name": "ร้าน", "kind": "buy"}).json()["id"]
    post(shelf, f"{INV}/documents/receipts", {"source_id": src, "lines": [{"material_code": "salt", "quantity": "100"}]})

    def adj(**kw):
        return post(kho, f"{INV}/materials/adjust", {"branch": CENTRAL, "material_code": "salt", **kw})
    assert adj(reason="count", quantity="1").status_code == 422
    assert adj(reason="waste", quantity="15", waste_kind="damaged").status_code == 200
    assert adj(reason="waste", quantity="6", waste_kind="damaged").status_code == 403
    assert adj(reason="consume", quantity="30").status_code == 422   # say what it was used for
    assert adj(reason="consume", quantity="30", note="หมูยอล็อตเช้า").status_code == 200
    assert waste(kho, 3).status_code == 200                          # products have their own limit


# ---------- 7-8: tracking and CSV ----------
def test_7_tracking_goes_off_only_when_everything_is_gone(shelf):
    kho, boss = worker("kho"), worker("boss", "manager")
    url = f"{INV}/variants/{NAEM}/track"
    assert post(kho, url, {"track": False}).status_code == 403
    r = post(boss, url, {"track": False})
    assert r.status_code == 409 and r.json()["params"]["places"] == [{"branch": "สาขาศรีณรงค์", "quantity": 5}, {"branch": "สาขาแจ้งสนิท", "quantity": 5}]
    StockLevel.objects.filter(variant__sku=NAEM).update(on_hand=0)
    assert post(boss, url, {"track": False}).status_code == 200
    assert post(kho, url, {"track": True}).status_code == 200
    assert list(AuditLog.objects.filter(action="inventory.track", target=NAEM).values_list("actor", flat=True)) == ["kho", "boss"]


def test_7b_goods_on_the_truck_also_keep_tracking_on(shelf):
    post(shelf, f"{INV}/documents/transfers", {"to_branch": STORE, "vehicle": "x", "lines": [{"sku": NAEM, "quantity": 5}]})
    StockLevel.objects.filter(variant__sku=NAEM).update(on_hand=0)
    r = post(shelf, f"{INV}/variants/{NAEM}/track", {"track": False})
    assert r.status_code == 409 and {"branch": None, "quantity": 5} in r.json()["params"]["places"]


HEADER = "sku,branch_code,tracking,on_hand,online_quota,low_stock_threshold\n"


def test_8_csv_is_for_opening_stock_and_managers(shelf):
    kho = worker("kho")
    text = HEADER + f"{PEPPER},{CENTRAL},stock,5,,\n"
    for path in ("preview", "apply"):
        assert post(kho, f"{INV}/import/{path}", {"csv": text}).status_code == 403
    row = post(shelf, f"{INV}/import/preview", {"csv": text}).json()["rows"][0]
    assert any(e["code"] == "CSV_ONLY_OPENING" for e in row["errors"])
    assert post(shelf, f"{INV}/import/apply", {"csv": text}).status_code == 422 and on_hand() == 100
    off = post(shelf, f"{INV}/import/preview", {"csv": HEADER + f"{PEPPER},{CENTRAL},none,,,\n"}).json()["rows"][0]
    assert off["errors"]                                             # tracking off through the back door
    ok = HEADER + f"{PEPPER},{CENTRAL},stock,100,7,3\n{PEPPER},bungwai,stock,12,,\n"
    assert post(shelf, f"{INV}/import/apply", {"csv": ok}).status_code == 200
    lv = StockLevel.objects.get(branch__code=CENTRAL, variant__sku=PEPPER)
    assert (lv.on_hand, lv.online_quota, lv.low_stock_threshold) == (100, 7, 3) and on_hand(branch="bungwai") == 12


# ---------- 9-10: slips and hidden products ----------
def test_9_whoever_sends_does_not_receive(shelf):
    boss = worker("boss", "manager")

    def send(c):
        return post(c, f"{INV}/documents/transfers", {"to_branch": STORE, "vehicle": "x", "lines": [{"sku": PEPPER, "quantity": 2}]}).json()

    def receive(c, d, **kw):
        return post(c, f"{INV}/documents/{d['number']}/receive", {"lines": [{"line_id": x["id"], "received": 2} for x in d["lines"]], **kw})
    d = send(boss)
    assert receive(boss, d, substitute_reason="ไม่มีใคร").status_code == 403
    assert receive(shelf, d).status_code == 422                      # someone else, but not the branch's manager: say why
    assert receive(shelf, d, substitute_reason="ผจก.ลา").status_code == 200
    mine = send(shelf)
    assert receive(shelf, mine).status_code == 422
    assert receive(shelf, mine, substitute_reason="ผจก.ลา").status_code == 200
    assert AuditLog.objects.filter(action="inventory.substitute_receive", target__in=[d["number"], mine["number"]]).count() == 2


def test_9b_whoever_returns_does_not_take_the_return_in(shelf):
    both = make_staff("both", "warehouse")
    both.staff_profile.branches.set(Branch.objects.filter(code__in=[CENTRAL, STORE]))
    c = login_as("both")
    d = post(c, f"{INV}/documents/returns", {"branch": STORE, "lines": [{"sku": NAEM, "quantity": 2}]}).json()
    lines = {"lines": [{"line_id": d["lines"][0]["id"], "restock": 2}]}
    assert post(c, f"{INV}/documents/{d['number']}/receive-return", lines).status_code == 403
    assert post(shelf, f"{INV}/documents/{d['number']}/receive-return", lines).status_code == 200


def test_10_a_hidden_product_stays_in_sight_until_it_is_gone(shelf):
    Product.objects.filter(variants__sku=NAEM).update(is_active=False)
    row = next(r for r in shelf.get(f"{INV}/stock").json() if r["sku"] == NAEM)
    assert row["is_hidden"] is True
    assert NAEM in [ln["sku"] for ln in post(shelf, f"{INV}/counts", {"branch": CENTRAL}).json()["lines"]]
    assert waste(shelf, 1, NAEM).status_code == 200
    assert post(shelf, f"{INV}/documents/transfers", {"to_branch": STORE, "vehicle": "x", "lines": [{"sku": NAEM, "quantity": 1}]}).status_code == 422
    assert post(shelf, f"{INV}/documents/returns", {"branch": STORE, "lines": [{"sku": NAEM, "quantity": 5}]}).status_code == 201
    StockLevel.objects.filter(variant__sku=NAEM).update(on_hand=0)
    assert NAEM in [r["sku"] for r in shelf.get(f"{INV}/stock").json()]         # still on the truck
    from maehai.inventory.models import Document
    Document.objects.filter(kind="return").update(status="closed")
    assert NAEM not in [r["sku"] for r in shelf.get(f"{INV}/stock").json()]


# ---------- 11: sales ----------
def test_11_cancelled_orders_are_not_revenue(staff_client, place):
    paid_order(place, staff_client)
    n, _ = paid_order(place, staff_client, items=[{"sku": PEPPER, "quantity": 2}])
    before = staff_client.get("/api/admin/reports/overview").json()
    assert before["current"]["paid_orders"] == 2 and before["current"]["cancelled_paid_orders"] == 0 and before["refunds_due"] == {"orders": 0, "amount_satang": 0}
    assert post(staff_client, f"/api/admin/orders/{n}/status", {"status": "cancelled"}).status_code == 200
    after = staff_client.get("/api/admin/reports/overview").json()
    gone = before["current"]["revenue_satang"] - after["current"]["revenue_satang"]
    assert gone > 0 and after["current"]["paid_orders"] == 1 and after["chart"]["current"][-1]["revenue_satang"] == after["current"]["revenue_satang"]
    assert (after["current"]["cancelled_paid_orders"], after["current"]["cancelled_paid_satang"]) == (1, gone) and after["refunds_due"] == {"orders": 1, "amount_satang": gone}
    assert {t["name"]: t["current"]["quantity"] for t in after["products"]["best"]}["หมูยอพริกไทยดำ"] == 1
    assert sum(s["current"]["revenue_satang"] for s in after["by_shipping"]) == after["current"]["revenue_satang"]


# ---------- 12: who sees which orders ----------
def test_12_staff_only_reach_orders_of_their_branches(shelf, place):
    mine = place(items=[{"sku": NAEM, "quantity": 1}], shipping_method="pickup-changsanit").json()["number"]
    other = place(items=[{"sku": PEPPER, "quantity": 1}], shipping_method="pickup-srinarong").json()
    mgr, sales = worker("mgr", "branch_manager", STORE), worker("sale", "sales", STORE)
    for c in (mgr, sales):
        assert [o["number"] for o in c.get("/api/admin/orders").json()["items"]] == [mine]
        assert c.get("/api/admin/reports/todo").json()["waiting_payment"] == 1
        assert c.get(f"/api/admin/orders/{mine}").status_code == 200
        assert c.get(f"/api/admin/orders/{other['number']}").status_code == 404
        assert post(c, f"/api/admin/orders/{other['number']}/status", {"status": "packing"}).status_code == 404
        assert post(c, f"/api/admin/orders/{other['number']}/branch", {"branch": STORE}).status_code == 404
    pid = post(shelf, f"/api/payments/{other['number']}/charge?token={other['token']}").json()["id"]
    assert post(sales, f"/api/admin/orders/{other['number']}/fee", {"fee_satang": 1}).status_code == 404
    assert post(sales, f"/api/admin/payments/{pid}/confirm").status_code == 404
    assert post(sales, f"/api/admin/payments/{pid}/reject", {"reason": "x"}).status_code == 404
    assert sales.get(f"/api/admin/payments/{pid}/slip").status_code == 404
    assert len(shelf.get("/api/admin/orders").json()["items"]) == 2
    assert shelf.get("/api/admin/reports/todo").json()["waiting_payment"] == 2


def test_12b_stock_todo_is_per_branch(shelf):
    post(shelf, f"{INV}/documents/transfers", {"to_branch": STORE, "vehicle": "x", "lines": [{"sku": PEPPER, "quantity": 2}]})
    a, b = worker("a", "branch_manager", STORE), worker("b", "branch_manager", "bungwai")
    assert a.get("/api/admin/reports/todo").json()["slips_to_receive"] == 1
    todo = b.get("/api/admin/reports/todo").json()
    assert (todo["slips_to_receive"], todo["low_stock"]) == (0, 0)


def test_staff_without_a_branch_are_listed(db, seeded, capsys):
    make_staff("lost", "sales")
    call_command("check_staff_branches")
    assert "lost" in capsys.readouterr().out


# ---------- 13: costs ----------
def test_13_only_people_who_buy_see_the_cost(shelf):
    src = post(shelf, f"{INV}/sources", {"name": "ร้าน", "kind": "buy"}).json()["id"]
    n = post(shelf, f"{INV}/documents/receipts", {"source_id": src, "lines": [{"sku": PEPPER, "quantity": 1, "unit_cost_satang": 6000}]}).json()["number"]
    kho = worker("kho")
    assert shelf.get(f"{INV}/documents/{n}").json()["lines"][0]["unit_cost_satang"] == 6000
    assert kho.get(f"{INV}/documents/{n}").json()["lines"][0]["unit_cost_satang"] is None


# ---------- 5: two people at the same moment (needs real row locks, so Postgres only) ----------
@pytest.mark.django_db(transaction=True)
def test_5_two_write_offs_at_once_cannot_both_use_the_last_of_the_limit():
    from threading import Barrier, Thread

    from django.db import connection
    from ninja.errors import HttpError

    from maehai.inventory import services

    if connection.vendor != "postgresql":
        pytest.skip("SQLite has no row locks")
    for c in ("seed_catalog", "seed_shipping", "seed_inventory"):
        call_command(c)
    branch = Branch.objects.get(code=CENTRAL)
    # Six different products: writing off the same one would already queue on that product's own row.
    ProductVariant.objects.update(price_satang=20000, track_stock=True)
    items = list(ProductVariant.objects.select_related("product")[:6])
    StockLevel.objects.bulk_create([StockLevel(branch=branch, variant=v, on_hand=50) for v in items])
    results, gate = [], Barrier(6)

    def go(i):
        gate.wait()
        try:
            services.write_off(branch=branch, variant=items[i], waste_kind="expired", quantity=1, actor=f"p{i}", approver=False)
            results.append("ok")
        except HttpError as e:
            results.append(e.status_code)
        finally:
            connection.close()
    threads = [Thread(target=go, args=(i,)) for i in range(6)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(map(str, results)) == ["403"] * 5 + ["ok"]
    assert limits.used_satang(branch) == 20000
