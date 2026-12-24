"""TrueMoney and the sandbox (docs/specs/payments.md, parts 6, 7 and 14)."""
import json
import os
import re
import subprocess
import sys
import time
from datetime import timedelta
from io import StringIO
from pathlib import Path

import pytest
from django.core.management import call_command
from django.db import connection
from django.utils import timezone

from maehai.core.models import AuditLog
from maehai.notifications.models import Outbox
from maehai.orders.models import Order
from maehai.payments import gateways, online
from maehai.payments.gateways.base import BadWebhook, ChargeStatus, GatewayError
from maehai.payments.gateways.fake import FakeTrueMoney, webhook
from maehai.payments.models import (
    Payment,
    ProviderEvent,
    ReceivingAccount,
    SandboxCharge,
    SandboxTransfer,
)
from tests.test_payments import png, upload

pytestmark = pytest.mark.django_db
JSON = "application/json"
HOOK = "/api/payments/webhooks/truemoney"


@pytest.fixture(autouse=True)
def sandbox(settings):
    settings.PAYMENTS_MODE = "sandbox"


def pay(client, o, method="truemoney"):
    return client.post(f"/api/payments/{o['number']}/charge?token={o['token']}&method={method}")


def check(client, o):
    return client.post(f"/api/payments/{o['number']}/check?token={o['token']}").json()


def view(c, o, staff=False):
    return c.get(f"/api/admin/orders/{o['number']}" if staff else f"/api/orders/{o['number']}", {} if staff else {"token": o["token"]}).json()


def app(client, p, outcome="approve", webhook="once", **over):
    """What the customer does in the pretend TrueMoney app."""
    return client.post(re.sub(r"^https?://[^/]+", "", p["pay_url"]), {"outcome": outcome, "webhook": webhook, **over})


def status(o):
    return Order.objects.get(number=o["number"]).status


def job():
    call_command("sync_payments", stdout=StringIO())


def ask_again():
    Payment.objects.update(provider_checked_at=None)


# ---------------------------------------------------------------- what any gateway must do (phase 3 runs the same on the real one)
class TestGatewayContract:
    @pytest.fixture
    def gateway(self):
        return FakeTrueMoney()

    def create(self, gateway, key="k1", **over):
        return gateway.create(**{"key": key, "amount_satang": 20500, "description": "MH-1", "return_url": "https://shop.test/o", "expires_at": timezone.now() + timedelta(minutes=15), **over})

    def test_a_new_charge_waits_and_has_a_page(self, gateway):
        c = self.create(gateway)
        assert c.id and c.status == ChargeStatus.PENDING and c.amount_satang == 20500 and c.pay_url.startswith("http")
        assert gateway.fetch(c.id).status == ChargeStatus.PENDING

    def test_the_same_key_makes_one_charge(self, gateway):
        assert self.create(gateway).id == self.create(gateway).id != self.create(gateway, key="k2").id

    def test_an_unknown_charge_is_an_error_not_an_answer(self, gateway):
        with pytest.raises(GatewayError):
            gateway.fetch("chrg_nothing")

    def test_only_its_own_fresh_signature_is_believed(self, gateway, monkeypatch):
        headers, raw = webhook("chrg_1")
        assert gateway.read_webhook(headers, raw).charge_id == "chrg_1"
        two = {**headers, "Omise-Signature": "00ff," + headers["Omise-Signature"]}           # while the secret is being replaced
        assert gateway.read_webhook(two, raw).charge_id == "chrg_1"
        for h, body in ((webhook("chrg_1", forged=True)[0], raw), (headers, raw + b" "), ({}, raw), ({**headers, "Omise-Signature": "é"}, raw),
                        ({**headers, "Omise-Signature-Timestamp": "x"}, raw)):
            with pytest.raises(BadWebhook):
                gateway.read_webhook(h, body)
        now = time.time()
        monkeypatch.setattr(time, "time", lambda: now + 301)
        with pytest.raises(BadWebhook):
            gateway.read_webhook(headers, raw)


# ---------------------------------------------------------------- the normal way
def test_paid_without_anybody_checking(client, place, staff_client, seeded, settings):
    settings.LINE_STAFF_IDS = ["Cstaff"]
    o = place().json()
    assert view(client, o)["pay_methods"] == ["promptpay", "truemoney"]
    p = pay(client, o).json()
    assert p["method"] == "truemoney" and p["status"] == "pending" and p["qr_payload"] is None and p["account"] is None and p["is_test"]
    r = app(client, p)
    assert r.status_code == 302 and o["token"] in r["Location"]
    seen = view(client, o)
    assert seen["status"] == "paid" and seen["payment"]["status"] == "confirmed" and seen["payment"]["pay_url"] is None and seen["pay_methods"] == []
    assert Outbox.objects.filter(kind="paid_online", recipient="Cstaff").count() == 1
    staff = view(staff_client, o, staff=True)["payment"]
    assert staff["provider_ref"].startswith("chrg_fake_") and staff["fee_satang"] == 581
    assert ProviderEvent.objects.get().handled_at is not None


def test_asking_twice_gives_the_same_page(client, place, seeded):
    o = place().json()
    assert pay(client, o).json()["pay_url"] == pay(client, o).json()["pay_url"] and SandboxCharge.objects.count() == 1


@pytest.mark.parametrize(("outcome", "failure"), [("decline", "declined"), ("no_funds", "no_funds")])
def test_a_refusal_can_be_tried_again(client, place, seeded, outcome, failure):
    o = place().json()
    p = pay(client, o).json()
    app(client, p, outcome)
    seen = view(client, o)
    assert seen["status"] == "waiting_payment" and seen["payment"]["status"] == "failed" and seen["payment"]["failure"] == failure
    again = pay(client, o).json()
    assert again["id"] != p["id"] and again["status"] == "pending"
    app(client, again)
    assert status(o) == "paid"


# ---------------------------------------------------------------- webhooks
def test_a_webhook_sent_twice_counts_once(client, place, seeded):
    o = place().json()
    app(client, pay(client, o).json(), webhook="twice")
    order = Order.objects.get()
    assert order.status == "paid" and order.events.filter(kind="status").count() == 1 and ProviderEvent.objects.count() == 1


def test_a_lost_webhook_is_made_up_for(client, place, seeded):
    a, b = place().json(), place().json()
    for o in (a, b):
        app(client, pay(client, o).json(), webhook="lost")
    assert status(a) == status(b) == "waiting_payment"
    assert check(client, a)["status"] == "confirmed" and status(a) == "paid"          # the customer came back
    job()                                                                             # nobody came back
    assert status(b) == "paid" and ProviderEvent.objects.count() == 0


def test_a_late_webhook(client, place, seeded):
    o = place().json()
    app(client, pay(client, o).json(), webhook="late")
    assert ProviderEvent.objects.count() == 0
    SandboxCharge.objects.update(webhook_at=timezone.now())
    job()
    job()
    assert status(o) == "paid" and ProviderEvent.objects.count() == 1


def test_a_forged_webhook_changes_nothing(client, place, seeded):
    o = place().json()
    ref = Payment.objects.get(pk=pay(client, o).json()["id"]).provider_ref
    headers, raw = webhook(ref, forged=True)
    r = client.post(HOOK, raw, content_type=JSON, headers=headers)
    assert r.status_code == 400 and r.json()["code"] == "BAD_WEBHOOK" and ProviderEvent.objects.count() == 0 and status(o) == "waiting_payment"


def test_a_real_webhook_for_a_charge_nobody_paid_changes_nothing(client, place, seeded):
    """The message is only a reason to ask. What it claims is never believed."""
    o = place().json()
    ref = Payment.objects.get(pk=pay(client, o).json()["id"]).provider_ref
    headers, raw = webhook(ref)
    raw_json = json.loads(raw)
    assert "status" not in raw_json["data"]
    assert client.post(HOOK, raw, content_type=JSON, headers=headers).status_code == 200
    assert status(o) == "waiting_payment" and ProviderEvent.objects.get().handled_at is None
    headers, raw = webhook("chrg_unknown")
    assert client.post(HOOK, raw, content_type=JSON, headers=headers).status_code == 200


def test_the_service_is_not_asked_all_the_time(client, place, seeded, monkeypatch):
    o = place().json()
    pay(client, o)
    asked = []
    real = FakeTrueMoney.fetch
    monkeypatch.setattr(FakeTrueMoney, "fetch", lambda self, ref: asked.append(ref) or real(self, ref))
    for _ in range(6):
        check(client, o)
    assert len(asked) == 1
    Payment.objects.update(provider_checked_at=timezone.now() - timedelta(seconds=6))
    check(client, o)
    assert len(asked) == 2


# ---------------------------------------------------------------- when it goes wrong
def test_truemoney_does_not_answer(client, place, seeded, settings):
    settings.SANDBOX_GATEWAY_DOWN = True
    o = place().json()
    r = pay(client, o)
    assert r.status_code == 503 and r.json()["code"] == "GATEWAY_DOWN"
    seen = view(client, o)
    assert seen["pay_methods"] == ["promptpay"] and seen["payment"]["failure"] == "unavailable"       # not offered again for a minute
    assert pay(client, o, "promptpay").status_code == 200


def test_it_stops_answering_after_the_customer_paid(client, place, seeded, settings):
    o = place().json()
    p = pay(client, o).json()
    app(client, p, webhook="lost")
    settings.SANDBOX_GATEWAY_DOWN = True
    assert check(client, o)["status"] == "pending"
    job()
    assert status(o) == "waiting_payment"                                              # not known is not "no"
    settings.SANDBOX_GATEWAY_DOWN = False
    ask_again()
    job()
    assert status(o) == "paid"


def test_leaving_the_app_open_too_long(client, place, seeded):
    o = place().json()
    p = pay(client, o).json()
    SandboxCharge.objects.update(expires_at=timezone.now())
    job()
    assert Payment.objects.get(pk=p["id"]).status == "expired" and app(client, p).status_code == 410
    assert pay(client, o).json()["id"] != p["id"]


def test_changing_to_promptpay_asks_first(client, place, seeded):
    o = place().json()
    app(client, pay(client, o).json(), webhook="lost")                                  # paid, but the shop does not know
    r = pay(client, o, "promptpay")
    assert r.status_code == 409 and status(o) == "paid" and Payment.objects.count() == 1


def test_paid_with_truemoney_after_changing_to_promptpay(client, place, staff_client, seeded):
    o = place().json()
    tm = pay(client, o).json()
    qr = pay(client, o, "promptpay").json()
    assert qr["method"] == "promptpay" and Payment.objects.get(pk=tm["id"]).status == "expired"
    app(client, tm)                                                                    # the app was still open
    assert status(o) == "paid" and Payment.objects.get(pk=tm["id"]).status == "confirmed" and Payment.objects.get(pk=qr["id"]).status == "expired"


def test_paid_both_ways(client, place, staff_client, seeded):
    o = place().json()
    tm = pay(client, o).json()
    qr = pay(client, o, "promptpay").json()
    upload(client, o)
    staff_client.post(f"/api/admin/payments/{qr['id']}/confirm", {}, content_type=JSON)
    app(client, tm)
    assert Payment.objects.get(pk=tm["id"]).status == "surplus"
    assert [(d["payment_id"], d["amount_satang"], d["reason"]) for d in view(staff_client, o, staff=True)["refunds_due"]] == [(tm["id"], 20500, "surplus")]
    r = staff_client.post(f"/api/admin/orders/{o['number']}/refund", {"amount_satang": 20500, "paid_on": timezone.localdate().isoformat(), "method": "gateway"}, content_type=JSON)
    assert r.status_code == 200 and r.json()["refunds_due"] == []


def test_cancelling_asks_first(client, place, staff_client, as_role, seeded):
    o = place().json()
    app(client, pay(client, o).json(), webhook="lost")
    url, body = f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"}
    assert as_role("sales").post(url, body, content_type=JSON).status_code == 403       # it turned out to be paid
    assert status(o) == "paid"
    r = staff_client.post(url, body, content_type=JSON).json()
    assert r["status"] == "cancelled" and r["refund_due_satang"] == 20500


def test_the_clean_up_job_never_cancels_a_paid_order(client, place, seeded):
    o = place().json()
    app(client, pay(client, o).json(), webhook="lost")
    Order.objects.update(created_at=timezone.now() - timedelta(hours=3))
    call_command("expire_unpaid_orders", stdout=StringIO())
    assert status(o) == "paid"


def test_money_that_comes_after_the_order_was_cancelled(client, place, staff_client, seeded):
    o = place().json()
    p = pay(client, o).json()
    staff_client.post(f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"}, content_type=JSON)
    app(client, p)
    assert status(o) == "cancelled" and view(staff_client, o, staff=True)["refund_due_satang"] == 20500


def test_a_new_fee_while_the_app_is_open(client, place, staff_client, seeded):
    o = place(shipping_method="cargo-ubon").json()
    fee = lambda satang: staff_client.post(f"/api/admin/orders/{o['number']}/fee", {"fee_satang": satang}, content_type=JSON)
    fee(10000)
    p = pay(client, o).json()
    fee(12000)
    app(client, p)
    seen = view(client, o)
    assert seen["status"] == "waiting_payment" and seen["payment"]["status"] == "short" and seen["payment"]["received_satang"] == 30500


# ---------------------------------------------------------------- who decides what
def test_staff_cannot_say_a_truemoney_payment_was_paid(client, place, staff_client, seeded):
    o = place().json()
    pid = pay(client, o).json()["id"]
    assert staff_client.post(f"/api/admin/payments/{pid}/confirm", {}, content_type=JSON).json()["code"] == "GATEWAY_DECIDES"
    r = client.post(f"/api/payments/{o['number']}/slip?token={o['token']}", {"slip": png(), "payment_id": pid})
    assert r.status_code == 409
    assert staff_client.post(f"/api/admin/payments/{pid}/check", {}, content_type=JSON).json()["status"] == "pending"


def test_the_owner_chooses_what_is_offered(client, place, staff_client, as_role, seeded):
    url = "/api/admin/payment-methods"
    assert as_role("manager").get(url).status_code == 403
    assert as_role("manager").put(f"{url}/truemoney", {"enabled": False}, content_type=JSON).status_code == 403
    o = place().json()
    assert staff_client.put(f"{url}/truemoney", {"enabled": False}, content_type=JSON).status_code == 200
    assert view(client, o)["pay_methods"] == ["promptpay"] and pay(client, o).json()["code"] == "METHOD_NOT_OFFERED"
    staff_client.put(f"{url}/truemoney", {"enabled": True}, content_type=JSON)
    staff_client.put(f"{url}/promptpay", {"enabled": False}, content_type=JSON)
    assert view(client, o)["pay_methods"] == ["truemoney"] and pay(client, o, "promptpay").json()["code"] == "METHOD_NOT_OFFERED"
    assert AuditLog.objects.filter(action="payment.method_switch").count() == 3
    assert staff_client.put(f"{url}/cash", {"enabled": True}, content_type=JSON).status_code == 422


def test_amounts_truemoney_does_not_take(client, place, seeded):
    o = place().json()
    Order.objects.update(subtotal_satang=1900)
    assert view(client, o)["pay_methods"] == ["promptpay"]
    r = pay(client, o)
    assert r.json()["code"] == "AMOUNT_NOT_ALLOWED" and r.json()["params"] == {"min_satang": 2000, "max_satang": 5000000}


# ---------------------------------------------------------------- the pretend bank
def bank(client, payload, **data):
    path = re.sub(r"^https?://[^/]+", "", payload)
    return client.post(path, data) if data else client.get(path)


def test_the_whole_promptpay_flow_without_real_money(client, place, staff_client, seeded):
    o = place().json()
    p = pay(client, o, "promptpay").json()
    assert p["qr_payload"].startswith("http://localhost:8000/api/sandbox/bank/") and "0812345678" not in p["qr_payload"] and p["is_test"]
    assert b"205.00" in bank(client, p["qr_payload"]).content
    r = bank(client, p["qr_payload"], amount="200")
    t = SandboxTransfer.objects.get()
    assert r["Location"].endswith(t.reference) and t.amount_satang == 20000
    slip = client.get(r["Location"] + "?slip=1")
    assert slip.content.startswith(b"\x89PNG") and slip.content == client.get(r["Location"] + "?slip=1").content
    assert client.post(r["Location"]).status_code == 302
    seen = view(staff_client, o, staff=True)["payment"]
    assert seen["status"] == "slip_submitted"
    assert staff_client.get("/api/sandbox/statement").content.count(t.reference.encode()) == 2
    r = staff_client.post(f"/api/admin/payments/{p['id']}/confirm", {"received_satang": 20000, "transaction_ref": t.reference}, content_type=JSON)
    assert r.json()["status"] == "short"
    rest = view(client, o)["payment"]["qr_payload"]
    assert b"5.00" in bank(client, rest).content


def test_the_old_qr_still_pays_the_old_account(client, place, staff_client, seeded):
    from maehai.payments import accounts
    from tests.conftest import receiving_account

    o = place().json()
    p = pay(client, o, "promptpay").json()
    accounts.activate(receiving_account("0899999999", "KBank", "draft"), actor="owner")
    assert b"replaced" in bank(client, p["qr_payload"]).content
    bank(client, p["qr_payload"], amount="205")
    assert SandboxTransfer.objects.get().account.bank == "SCB"
    ReceivingAccount.objects.filter(bank="SCB").update(status="closed")
    assert bank(client, p["qr_payload"], amount="205").status_code == 409


def test_testing_an_account_in_the_sandbox(client, staff_client, seeded):
    a = ReceivingAccount.objects.get()
    qr = staff_client.get(f"/api/admin/payment-accounts/{a.pk}/test-qr").json()["qr_payload"]
    assert qr.startswith("http") and bank(client, qr, amount="1").status_code == 302


# ---------------------------------------------------------------- sandbox and real money never mix
def test_nothing_of_the_sandbox_in_live_mode(client, place, staff_client, seeded, settings):
    o = place().json()
    tm = pay(client, o).json()
    qr = pay(client, o, "promptpay").json()
    settings.PAYMENTS_MODE = "live"
    assert client.get("/api/payments/mode").json() == {"test_mode": False}
    for url in (tm["pay_url"], qr["qr_payload"], "http://x/api/sandbox/statement"):
        assert staff_client.get(re.sub(r"^https?://[^/]+", "", url)).status_code == 404
    assert view(client, o)["pay_methods"] == ["promptpay"]                              # no payment service is connected
    fresh = pay(client, o, "promptpay").json()
    assert fresh["id"] != qr["id"] and fresh["qr_payload"].startswith("000201") and not fresh["is_test"]
    assert pay(client, place().json()).json()["code"] == "METHOD_NOT_OFFERED"
    headers, raw = webhook("chrg_1")
    assert client.post(HOOK, raw, content_type=JSON, headers=headers).status_code == 404


def test_test_payments_are_never_sales(client, place, staff_client, seeded, settings):
    o = place().json()
    app(client, pay(client, o).json())
    for mode in ("sandbox", "live"):
        settings.PAYMENTS_MODE = mode
        s = staff_client.get("/api/admin/reports/summary").json()
        assert s["current"] == {"revenue_satang": 0, "paid_orders": 0, "avg_order_satang": 0} and s["top_products"] == []
    settings.PAYMENTS_MODE = "sandbox"
    staff_client.post(f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"}, content_type=JSON)
    due = lambda: staff_client.get("/api/admin/reports/summary").json()["cancelled_paid"]["waiting_orders"]
    assert due() == 1
    settings.PAYMENTS_MODE = "live"
    assert due() == 0


@pytest.mark.parametrize(("env", "starts"), [
    ({"PAYMENTS_MODE": "sandbox"}, True), ({"PAYMENTS_MODE": "sandbox", "TRUEMONEY_SECRET_KEY": "skey_test_1"}, True),
    ({"PAYMENTS_MODE": "sandbox", "TRUEMONEY_SECRET_KEY": "skey_1"}, False), ({"PAYMENTS_MODE": "live", "TRUEMONEY_SECRET_KEY": "skey_1"}, True),
    ({"PAYMENTS_MODE": "tset"}, False)])
def test_the_server_refuses_a_dangerous_mix(env, starts):
    base = {k: v for k, v in os.environ.items() if not k.startswith(("PAYMENTS_", "TRUEMONEY_"))}
    r = subprocess.run([sys.executable, "-c", "import config.settings"], cwd=Path(__file__).resolve().parent.parent, capture_output=True, env={**base, **env}, check=False)
    assert (r.returncode == 0) == starts, r.stderr.decode()[-300:]


# ---------------------------------------------------------------- at the same moment
@pytest.mark.django_db(transaction=True)
def test_the_webhook_and_the_customer_come_back_together(client, order_payload):
    from threading import Barrier, Thread

    from django.db import connections

    from tests.conftest import receiving_account

    if connection.vendor != "postgresql":
        pytest.skip("needs row locks")
    for cmd in ("seed_catalog", "seed_shipping", "seed_inventory"):
        call_command(cmd, stdout=StringIO())
    receiving_account()
    o = client.post("/api/orders", order_payload(), content_type=JSON).json()
    p = pay(client, o).json()
    app(client, p, webhook="lost")
    gate, failures = Barrier(6), []

    def run():
        try:
            gate.wait()
            online.sync(Payment.objects.get(pk=p["id"]), now=True)
        except Exception as e:  # noqa: BLE001 - reported below
            failures.append(repr(e))
        finally:
            connections.close_all()

    threads = [Thread(target=run) for _ in range(6)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    order = Order.objects.get()
    assert failures == [] and order.status == "paid" and order.events.filter(kind="status").count() == 1
    assert gateways.is_sandbox()
