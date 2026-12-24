"""Changing the bank account, and money that does not arrive as asked (docs/specs/payments.md; P1-P8 are the holes in part 2)."""
from datetime import timedelta
from io import StringIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from maehai.core.models import AuditLog
from maehai.notifications.models import Outbox
from maehai.orders.models import Order
from maehai.payments.models import Payment, PaymentSlip, ReceivingAccount
from tests.conftest import receiving_account
from tests.test_payments import charge, png, upload

pytestmark = pytest.mark.django_db
JSON = "application/json"
URL = "/api/admin/payment-accounts"
OLD, NEW = "0066812345678", "0066899999999"       # as they appear inside a QR
PASSWORD = "pw-test-123"


def post(c, url, body=None):
    return c.post(url, body or {}, content_type=JSON)


def switch(c, account, **over):
    return post(c, f"{URL}/{account.pk}/activate", {"password": PASSWORD, "reason": "new bank", **over})


def confirm(c, pid, **body):
    return post(c, f"/api/admin/payments/{pid}/confirm", body)


def paid_into(client, o, payment_id):
    return client.post(f"/api/payments/{o['number']}/slip?token={o['token']}", {"slip": slip(), "payment_id": payment_id})


_n = iter(range(10_000))


def slip():
    """Every call is another picture."""
    from io import BytesIO

    from PIL import Image

    buf = BytesIO()
    Image.new("RGB", (8, 8), (next(_n) % 256, 7, 9)).save(buf, "PNG", pnginfo=_note())
    return SimpleUploadedFile("s.png", buf.getvalue(), content_type="image/png")


def _note():
    from PIL.PngImagePlugin import PngInfo

    info = PngInfo()
    info.add_text("n", str(next(_n)))
    return info


@pytest.fixture
def kbank(seeded):
    return receiving_account("0899999999", "KBank", "draft")


def view(c, o, staff=False):
    return c.get(f"/api/admin/orders/{o['number']}" if staff else f"/api/orders/{o['number']}", {} if staff else {"token": o["token"]}).json()


# ---------------------------------------------------------------- the switch
def test_p1_nobody_gets_the_old_qr_after_a_switch(client, place, staff_client, kbank):
    orders = [place().json() for _ in range(3)]
    first = [charge(client, o).json() for o in orders]
    assert all(OLD in p["qr_payload"] for p in first)
    assert switch(staff_client, kbank).status_code == 200
    for o, was in zip(orders, first, strict=True):
        seen = view(client, o)
        assert seen["payment"]["status"] == "expired" and seen["payment"]["qr_payload"] is None
        again = charge(client, o).json()
        assert again["id"] != was["id"] and NEW in again["qr_payload"] and OLD not in again["qr_payload"]
        assert again["account"] == {"bank": "KBank", "last4": "9999", "account_name": "Mae Hai", "status": "active"}
        assert [(q["id"], q["account"]["bank"]) for q in view(client, o)["other_qrs"]] == [(was["id"], "SCB")]


def test_p2_a_slip_stays_with_the_qr_that_was_paid(client, place, staff_client, kbank):
    o = place().json()
    old = charge(client, o).json()["id"]
    switch(staff_client, kbank)
    new = charge(client, o).json()["id"]
    assert paid_into(client, o, old).json()["id"] == old
    p = view(staff_client, o, staff=True)["payment"]
    assert p["id"] == old and p["account"]["bank"] == "SCB" and p["account"]["status"] == "retiring"
    assert Payment.objects.get(pk=new).status == "expired"           # one thing at a time: no open QR while a slip is checked
    assert confirm(staff_client, old).json()["status"] == "confirmed"
    assert view(staff_client, o, staff=True)["status"] == "paid"


def test_p2_an_old_page_sends_no_payment_id(client, place, staff_client, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    Payment.objects.update(expires_at=timezone.now() - timedelta(minutes=1))
    assert upload(client, o).json()["id"] == pid


def test_a_slip_cannot_be_put_on_somebody_elses_payment(client, place, seeded):
    mine, theirs = place().json(), place().json()
    pid = charge(client, theirs).json()["id"]
    assert paid_into(client, mine, pid).status_code == 404


def test_switching_back_and_the_same_number_at_another_bank(client, place, staff_client, kbank):
    scb = ReceivingAccount.objects.get(status="active")
    switch(staff_client, kbank)
    assert switch(staff_client, scb).status_code == 200              # still watched, so it can take over again
    assert [a.status for a in ReceivingAccount.objects.order_by("id")] == ["active", "retiring"]
    r = post(staff_client, URL, {"id_type": "phone", "promptpay_id": "081-234-5678", "bank": "BBL", "account_name": "Mae Hai"})
    assert r.status_code == 201 and r.json()["promptpay_id"] == "0812345678"
    assert post(staff_client, URL, {"id_type": "phone", "promptpay_id": "0812345678", "bank": "SCB", "account_name": "x"}).status_code == 409


def test_what_a_switch_asks_for(staff_client, kbank):
    assert switch(staff_client, kbank, password="wrong").json()["code"] == "WRONG_PASSWORD"
    ReceivingAccount.objects.filter(pk=kbank.pk).update(name_checked_at=None)
    assert switch(staff_client, kbank).json()["code"] == "ACCOUNT_NAME_NOT_CHECKED"
    qr = staff_client.get(f"{URL}/{kbank.pk}/test-qr").json()
    assert NEW in qr["qr_payload"] and qr["amount_satang"] == 100
    assert post(staff_client, f"{URL}/{kbank.pk}/name-checked").status_code == 200
    assert switch(staff_client, kbank).status_code == 200
    assert switch(staff_client, kbank).json()["code"] == "ACCOUNT_ALREADY_ACTIVE"


def test_a_switch_is_seen_by_everyone(staff_client, client, place, kbank, settings, as_role):
    settings.LINE_STAFF_IDS = ["Cstaff"]
    o = place().json()
    charge(client, o)
    Order.objects.update(line_user_id="Ucustomer")
    Outbox.objects.all().delete()
    switch(staff_client, kbank)
    assert sorted(Outbox.objects.values_list("recipient", "kind")) == [("Cstaff", "account_changed"), ("Ucustomer", "qr_replaced")]
    log = AuditLog.objects.get(action="payment.account_switch")
    assert log.actor == "owner" and log.detail == "new bank" and log.data == {"old": "SCB ··5678"} and "0899999999" not in log.target
    assert as_role("sales").get("/api/admin/reports/todo").json()["account_change"]["account"] == "KBank ··9999"
    ReceivingAccount.objects.update(activated_at=timezone.now() - timedelta(hours=25), retired_at=timezone.now() - timedelta(hours=25))
    assert staff_client.get("/api/admin/reports/todo").json()["account_change"] is None


@pytest.mark.parametrize("role", ["manager", "sales", "branch_manager", "warehouse", "content"])
def test_only_the_owner(as_role, kbank, role):
    c = as_role(role)
    assert c.get(URL).status_code == 403 and switch(c, kbank).status_code == 403
    assert post(c, f"{URL}/{kbank.pk}/block", {"reason": "x"}).status_code == 403
    assert ReceivingAccount.objects.get(pk=kbank.pk).status == "draft"


def test_guessing_the_password_and_switching_too_often_are_stopped(staff_client, kbank, settings):
    settings.RATE_LIMIT_ENABLED = True
    scb = ReceivingAccount.objects.get(status="active")
    for a in (kbank, scb, kbank):
        assert switch(staff_client, a).status_code == 200
    assert switch(staff_client, scb).status_code == 429
    assert post(staff_client, f"{URL}/{kbank.pk}/block", {"reason": "stolen"}).status_code == 200      # stopping always works
    from django.core.cache import cache

    cache.clear()
    for _ in range(5):
        assert switch(staff_client, scb, password="no").status_code == 403
    assert switch(staff_client, scb).status_code == 429


@pytest.mark.parametrize(("kind", "number", "ok"), [
    ("phone", "0812345678", True), ("phone", "12345", False), ("phone", "0212345678", False), ("phone", "+66812345678", False), ("phone", "", False),
    ("tax_id", "0-1055-36000-31-5", False), ("national_id", "1101700230708", True), ("national_id", "1101700230709", False),
    ("tax_id", "1101700230708000", False), ("phone", "1101700230708", False),
])
def test_p4_only_real_numbers_become_an_account(staff_client, seeded, kind, number, ok):
    r = post(staff_client, URL, {"id_type": kind, "promptpay_id": number, "bank": "TTB", "account_name": "x"})
    assert (r.status_code == 201) == ok and (ok or r.json()["code"] == "BAD_PROMPTPAY_ID"), r.content


# ---------------------------------------------------------------- after the switch
def test_the_old_account_is_watched_before_it_is_closed(client, place, staff_client, kbank):
    scb = ReceivingAccount.objects.get(status="active")
    o = place().json()
    old = charge(client, o).json()["id"]
    switch(staff_client, kbank)
    paid_into(client, o, old)
    close = lambda: post(staff_client, f"{URL}/{scb.pk}/close")
    assert close().json() == {**close().json(), "code": "ACCOUNT_HAS_SLIPS", "params": {"count": 1}}
    confirm(staff_client, old)
    assert close().json()["code"] == "ACCOUNT_STILL_WATCHED"
    ReceivingAccount.objects.filter(pk=scb.pk).update(retired_at=timezone.now() - timedelta(days=7, minutes=1))
    assert close().json()["status"] == "closed"
    assert switch(staff_client, scb).json()["code"] == "ACCOUNT_CANNOT_BE_USED"
    assert staff_client.delete(f"{URL}/{scb.pk}").status_code == 409


def test_an_emergency_stop(client, place, staff_client, as_role, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    Order.objects.update(line_user_id="Ucustomer")
    account = ReceivingAccount.objects.get()
    assert post(staff_client, f"{URL}/{account.pk}/block", {"reason": "frozen"}).json()["status"] == "blocked"
    assert charge(client, o).json()["code"] == "PROMPTPAY_NOT_SET"
    assert "อย่าโอน" in Outbox.objects.get(kind="qr_replaced").text
    assert paid_into(client, o, pid).status_code == 200              # what was sent before is not lost
    assert confirm(as_role("sales"), pid).json()["code"] == "ACCOUNT_IS_BLOCKED"
    assert confirm(staff_client, pid).json()["status"] == "confirmed"


# ---------------------------------------------------------------- slips
def test_p3_a_slip_pays_once(client, place, staff_client, seeded):
    a, b = place().json(), place().json()
    pa, pb = (charge(client, o).json()["id"] for o in (a, b))
    upload(client, a), upload(client, b)                              # the same picture
    assert view(staff_client, b, staff=True)["payment"]["slip_used_by"] is None
    assert confirm(staff_client, pa).status_code == 200
    assert view(staff_client, b, staff=True)["payment"]["slip_used_by"] == a["number"]
    r = confirm(staff_client, pb)
    assert r.status_code == 409 and r.json()["code"] == "SLIP_ALREADY_USED" and r.json()["params"] == {"order": a["number"]}
    assert Order.objects.get(number=b["number"]).status == "waiting_payment"


def test_p3_a_transaction_number_pays_once(client, place, staff_client, seeded):
    a, b = place().json(), place().json()
    pa, pb = (charge(client, o).json()["id"] for o in (a, b))
    paid_into(client, a, pa), paid_into(client, b, pb)
    assert confirm(staff_client, pa, transaction_ref="0153 5411-3027aor05418").status_code == 200
    assert PaymentSlip.objects.get(payment=pa).transaction_ref == "015354113027AOR05418"
    assert confirm(staff_client, pb, transaction_ref="015354113027AOR05418").json()["code"] == "SLIP_ALREADY_USED"


def test_the_database_refuses_a_second_use(client, place, seeded):
    p = Payment.objects.get(pk=charge(client, place().json()).json()["id"])
    PaymentSlip.objects.create(payment=p, sha256="a" * 64, used=True, transaction_ref="T1")
    for same in ({"sha256": "a" * 64, "used": True}, {"transaction_ref": "T1"}):
        with pytest.raises(IntegrityError), transaction.atomic():
            PaymentSlip.objects.create(payment=p, **same)
    PaymentSlip.objects.create(payment=p, sha256="a" * 64)            # sent again, not used: fine


def test_p6_a_second_slip_keeps_the_first(client, place, staff_client, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    paid_into(client, o, pid), paid_into(client, o, pid)
    p = view(staff_client, o, staff=True)["payment"]
    assert len(p["earlier_slip_urls"]) == 1 and staff_client.get(p["earlier_slip_urls"][0]).status_code == 200
    seen = view(client, o)["payment"]
    assert seen["earlier_slip_urls"] == [] and seen["slip_url"] is None


def test_earlier_slips_follow_the_branch(client, place, staff_client, as_role, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    paid_into(client, o, pid), paid_into(client, o, pid)
    url = view(staff_client, o, staff=True)["payment"]["earlier_slip_urls"][0]
    assert client.get(url).status_code == 401 and as_role("warehouse").get(url).status_code == 403
    assert as_role("sales").get(url).status_code == 200
    from django.contrib.auth import get_user_model

    get_user_model().objects.get(username="user-sales").staff_profile.branches.clear()
    assert as_role("sales").get(url).status_code == 404


def test_p7_a_slip_is_a_picture(client, place, seeded):
    o = place().json()
    charge(client, o)
    assert upload(client, o, SimpleUploadedFile("s.png", b"<html>no</html>", content_type="image/png")).status_code == 422
    assert PaymentSlip.objects.count() == 0


def test_p8_who_confirmed_what_into_which_account(client, place, staff_client, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    paid_into(client, o, pid)
    confirm(staff_client, pid, transaction_ref="T9")
    confirm(staff_client, pid)                                        # pressed twice: one entry
    log = AuditLog.objects.get(action="payment.confirm")
    assert log.target == o["number"] and log.data == {"amount_satang": 20500, "account": "SCB ··5678", "status": "confirmed", "reference": "T9"}


# ---------------------------------------------------------------- not the amount that was asked, or not in time
def refund(c, o, amount, **over):
    return post(c, f"/api/admin/orders/{o['number']}/refund", {"amount_satang": amount, "paid_on": timezone.localdate().isoformat(), "method": "transfer", **over})


def owed(c, o):
    return [(d["amount_satang"], d["reason"]) for d in view(c, o, staff=True)["refunds_due"]]


def waiting(c):
    s = c.get("/api/admin/reports/summary").json()["cancelled_paid"]
    listed = c.get("/api/admin/orders", {"refund_due": "true"}).json()["items"]
    assert len(listed) == s["waiting_orders"]
    return s["waiting_orders"], s["waiting_satang"]


def test_too_little_waits_for_the_rest(client, place, staff_client, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    paid_into(client, o, pid)
    assert confirm(staff_client, pid, received_satang=20000).json()["status"] == "short"
    seen = view(client, o)
    assert seen["status"] == "waiting_payment" and seen["payment"]["received_satang"] == 20000 and "5.00" in seen["payment"]["qr_payload"]
    assert charge(client, o).json()["id"] == pid and owed(staff_client, o) == []
    assert post(staff_client, f"/api/admin/orders/{o['number']}/status", {"status": "packing"}).status_code == 409
    paid_into(client, o, pid)
    assert confirm(staff_client, pid, received_satang=20500, transaction_ref="T2").json()["status"] == "confirmed"
    assert view(client, o)["status"] == "paid" and waiting(staff_client) == (0, 0)
    assert PaymentSlip.objects.filter(payment=pid, used=True).count() == 2


def test_a_refused_top_up_keeps_what_arrived(client, place, staff_client, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    paid_into(client, o, pid)
    confirm(staff_client, pid, received_satang=20000)
    paid_into(client, o, pid)
    assert post(staff_client, f"/api/admin/payments/{pid}/reject", {"reason": "x"}).json()["status"] == "short"
    assert view(client, o)["payment"]["received_satang"] == 20000


def test_too_little_and_never_the_rest(client, place, staff_client, as_role, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    paid_into(client, o, pid)
    confirm(staff_client, pid, received_satang=20000)
    cancel = f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"}
    assert post(as_role("sales"), *cancel).status_code == 403         # money came in, so this is the stronger permission
    Order.objects.update(created_at=timezone.now() - timedelta(hours=3))
    call_command("expire_unpaid_orders", stdout=StringIO())
    assert view(client, o)["status"] == "waiting_payment"             # the time to pay started over
    Order.objects.get().events.update(created_at=timezone.now() - timedelta(hours=2))
    call_command("expire_unpaid_orders", stdout=StringIO())
    assert view(client, o)["status"] == "cancelled" and owed(staff_client, o) == [(20000, "cancelled")]
    assert waiting(staff_client) == (1, 20000)


def test_too_much_goes_back_and_a_later_cancel_owes_only_the_rest(client, place, staff_client, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    paid_into(client, o, pid)
    assert confirm(staff_client, pid, received_satang=25500).json()["status"] == "confirmed"
    assert view(client, o)["status"] == "paid" and owed(staff_client, o) == [(5000, "overpaid")] and waiting(staff_client) == (1, 5000)
    assert staff_client.get("/api/admin/reports/summary").json()["current"]["revenue_satang"] == 20500
    assert refund(staff_client, o, 5001).status_code == 422
    assert refund(staff_client, o, 5000).status_code == 200 and waiting(staff_client) == (0, 0)
    post(staff_client, f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"})
    assert owed(staff_client, o) == [(20500, "cancelled")]
    assert refund(staff_client, o, 20000, note="fee").status_code == 200 and waiting(staff_client) == (0, 0)
    assert len(view(staff_client, o, staff=True)["refunds"]) == 2


def test_p5_money_after_the_order_was_cancelled(client, place, staff_client, seeded):
    o = place().json()
    pid = charge(client, o).json()["id"]
    post(staff_client, f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"})
    assert paid_into(client, o, pid).json()["status"] == "slip_submitted"
    assert staff_client.get("/api/admin/reports/todo").json()["slips_to_check"] == 1
    assert confirm(staff_client, pid).json()["status"] == "surplus"
    assert view(client, o)["status"] == "cancelled" and owed(staff_client, o) == [(20500, "surplus")] and waiting(staff_client) == (1, 20500)
    assert staff_client.get("/api/admin/reports/summary").json()["current"]["revenue_satang"] == 0
    assert refund(staff_client, o, 20500).status_code == 200 and view(client, o)["refund"]["amount_satang"] == 20500


def test_paid_twice(client, place, staff_client, kbank):
    o = place().json()
    old = charge(client, o).json()["id"]
    switch(staff_client, kbank)
    new = charge(client, o).json()["id"]
    paid_into(client, o, new), confirm(staff_client, new)
    paid_into(client, o, old)
    seen = view(staff_client, o, staff=True)
    assert seen["status"] == "paid" and seen["payment"]["id"] == old and [p["id"] for p in seen["other_payments"]] == [new]
    assert confirm(staff_client, old).json()["status"] == "surplus"
    seen = view(staff_client, o, staff=True)
    assert seen["payment"]["id"] == new and owed(staff_client, o) == [(20500, "surplus")]
    assert view(client, o)["refunds_due"] == [] and view(client, o)["other_payments"] == []


# ---------------------------------------------------------------- at the same moment (row locks need Postgres)
@pytest.mark.django_db(transaction=True)
def test_a_qr_made_during_a_switch_is_for_the_new_account(client, order_payload):
    from threading import Barrier, Thread

    from django.db import connections

    if connection.vendor != "postgresql":
        pytest.skip("needs row locks")
    from maehai.payments import accounts, services

    for cmd in ("seed_catalog", "seed_shipping", "seed_inventory"):
        call_command(cmd, stdout=StringIO())
    receiving_account()
    new = receiving_account("0899999999", "KBank", "draft")
    orders = [Order.objects.get(number=client.post("/api/orders", order_payload(), content_type=JSON).json()["number"]) for _ in range(8)]
    gate, failures = Barrier(len(orders) + 1), []

    def run(what):
        try:
            gate.wait()
            what()
        except Exception as e:  # noqa: BLE001 - reported below
            failures.append(repr(e))
        finally:
            connections.close_all()

    threads = [Thread(target=run, args=(lambda o=o: services.start_payment(o),)) for o in orders]
    threads.append(Thread(target=run, args=(lambda: accounts.activate(new, actor="owner"),)))
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert failures == []
    assert not Payment.objects.filter(status="pending").exclude(receiving_account=new).exists()


@pytest.mark.django_db(transaction=True)
def test_two_people_confirm_one_slip_for_two_orders(client, order_payload):
    from threading import Barrier, Thread

    from django.db import connections

    if connection.vendor != "postgresql":
        pytest.skip("needs row locks")
    from maehai.core.errors import ApiError
    from maehai.payments import services

    for cmd in ("seed_catalog", "seed_shipping", "seed_inventory"):
        call_command(cmd, stdout=StringIO())
    receiving_account()
    payments = []
    for _ in range(2):
        o = client.post("/api/orders", order_payload(), content_type=JSON).json()
        payments.append(services.submit_slip(services.start_payment(Order.objects.get(number=o["number"])), png()))
    gate, results = Barrier(2), []

    def run(p):
        try:
            gate.wait()
            results.append(services.confirm(p, actor="x").status)
        except ApiError as e:
            results.append(e.body["code"])
        finally:
            connections.close_all()

    threads = [Thread(target=run, args=(p,)) for p in payments]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(results) == ["SLIP_ALREADY_USED", "confirmed"]


def test_the_first_account_can_be_named_once(staff_client, seeded):
    a = ReceivingAccount.objects.get()
    ReceivingAccount.objects.update(bank="", account_name="")
    r = post(staff_client, f"{URL}/{a.pk}/describe", {"bank": "SCB", "account_name": "Mae Hai"})
    assert (r.json()["bank"], r.json()["account_name"], r.json()["status"]) == ("SCB", "Mae Hai", "active")
    again = post(staff_client, f"{URL}/{a.pk}/describe", {"bank": "Other", "account_name": "Somebody"}).json()
    assert (again["bank"], again["account_name"]) == ("SCB", "Mae Hai")
