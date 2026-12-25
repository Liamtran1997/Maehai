"""Knowing when something stops, forgetting customers and the backup. docs/specs/operations.md"""
import os
import shutil
import subprocess
import tempfile
from datetime import datetime, timedelta
from io import BytesIO, StringIO
from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.utils import timezone
from PIL import Image

from maehai.core import health
from maehai.core.models import Heartbeat
from maehai.coupons.models import CouponRedemption
from maehai.notifications.models import Outbox
from maehai.orders import privacy
from maehai.orders.models import Order
from maehai.payments.models import Payment, PaymentSlip
from tests.test_reports import paid_order

pytestmark = pytest.mark.django_db
JSON = "application/json"
codes = lambda now=None: [p.code for p in health.problems(now)]


@pytest.fixture
def watched(settings):
    settings.WATCH_BACKGROUND = True


@pytest.fixture
def all_well(watched):
    for name in (health.WORKER, health.SCHEDULER, health.BACKUP, *(f"job:{j}" for j in health.JOBS)):
        health.beat(name)


# ---------------------------------------------------------------- what stopped
def test_silence_is_noticed(all_well):
    assert codes() == []
    at = lambda **ago: timezone.now() + timedelta(**ago)
    assert codes(at(minutes=6)) == ["WORKER_STOPPED", "SCHEDULER_STOPPED"]
    assert "BACKUP_MISSING" not in codes(at(hours=29)) and "BACKUP_MISSING" in codes(at(hours=31))


def test_a_new_server_without_anything_running(watched):
    assert codes() == ["WORKER_STOPPED", "SCHEDULER_STOPPED", "BACKUP_MISSING"]


def test_one_job_that_keeps_failing(all_well):
    Heartbeat.objects.filter(name="job:sync_payments").update(at=timezone.now() - timedelta(minutes=14))
    (p,) = health.problems()
    assert (p.code, p.params) == ("JOB_FAILING", {"job": "sync_payments"})


def test_the_programs_leave_heartbeats(watched, monkeypatch):
    call_command("run_scheduler", "--once", stdout=StringIO())
    call_command("beat", "backup")
    assert codes() == ["WORKER_STOPPED"]
    from maehai.notifications.management.commands import send_notifications

    def stop(_):
        raise KeyboardInterrupt
    monkeypatch.setattr(send_notifications.time, "sleep", stop)
    with pytest.raises(KeyboardInterrupt):
        call_command("send_notifications", "--loop")
    assert codes() == []


def test_a_failing_job_leaves_none(watched, monkeypatch):
    from maehai.core.management.commands import run_scheduler

    def boom(name):
        if name == "expire_unpaid_orders":
            raise RuntimeError
    monkeypatch.setattr(run_scheduler, "call_command", boom)
    call_command("run_scheduler", "--once")
    assert [p.params["job"] for p in health.problems() if p.code == "JOB_FAILING"] == ["expire_unpaid_orders"]


def test_the_monitor_outside_gets_a_503_without_details(client, all_well):
    r = client.get("/api/health/full")
    assert r.status_code == 200 and r.json() == {"status": "ok", "problems": []}
    Heartbeat.objects.filter(name="job:sync_payments").delete()
    r = client.get("/api/health/full")
    assert r.status_code == 503 and r.json() == {"status": "problem", "problems": ["JOB_FAILING"]}
    assert client.get("/api/health").json() == {"status": "ok", "version": "dev"}      # which commit runs, for deploy.sh
    assert client.get("/api/health").status_code == 200                      # Docker's own check: the API itself is fine


def test_staff_hear_about_a_problem_once(all_well, settings):
    settings.LINE_STAFF_IDS = ["Cstaff"]
    told = lambda: Outbox.objects.filter(kind="background_problem").count()
    health.alert_staff()
    assert told() == 0
    Heartbeat.objects.filter(name=health.BACKUP).delete()
    health.alert_staff(); health.alert_staff()
    assert told() == 1 and "สำรองข้อมูล" in Outbox.objects.get().text
    health.beat(health.BACKUP); health.alert_staff()
    Heartbeat.objects.filter(name=health.BACKUP).delete(); health.alert_staff()
    assert told() == 2                                                        # it came back
    Heartbeat.objects.all().delete(); health.alert_staff()
    assert Outbox.objects.filter(text__contains="หยุดทำงาน").count() == 1     # the scheduler; the worker does not report itself


def test_only_those_in_charge_see_problems(as_role, watched):
    seen = {role: [p["code"] for p in as_role(role).get("/api/admin/reports/todo").json()["problems"]] for role in ("owner", "manager", "sales", "branch_manager")}
    assert seen["owner"] == seen["manager"] == ["WORKER_STOPPED", "SCHEDULER_STOPPED", "BACKUP_MISSING"] and not seen["sales"] and not seen["branch_manager"]


# ---------------------------------------------------------------- LINE messages that were not sent
def test_failed_messages_are_sent_again_or_put_away(staff_client, as_role, place):
    order = Order.objects.get(number=place().json()["number"])
    a, b = (Outbox.objects.create(audience="customer", recipient="U1", kind="paid", text=t, order=order, status="failed", attempts=5, last_error="HTTP 400") for t in "ab")
    assert staff_client.get("/api/admin/reports/todo").json()["problems"] == [{"code": "LINE_NOT_SENT", "detail": "2 LINE messages could not be sent", "params": {"count": 2}}]
    rows = staff_client.get("/api/admin/failed-messages").json()
    assert [r["text"] for r in rows] == ["b", "a"] and rows[0]["order"] == order.number and "U1" not in str(rows)
    assert [r["text"] for r in staff_client.post(f"/api/admin/failed-messages/{a.pk}/retry").json()] == ["b"]
    assert staff_client.post(f"/api/admin/failed-messages/{b.pk}/dismiss").json() == []
    a.refresh_from_db(); b.refresh_from_db()
    assert (a.status, a.attempts, b.status) == ("pending", 0, "dismissed")
    assert staff_client.post(f"/api/admin/failed-messages/{a.pk}/retry").status_code == 404
    assert as_role("sales").get("/api/admin/failed-messages").status_code == 403


# ---------------------------------------------------------------- forgetting customers
def slip_for(client, o):
    buf = BytesIO()
    Image.new("RGB", (2, 2)).save(buf, "PNG")
    pid = client.post(f"/api/payments/{o['number']}/charge?token={o['token']}").json()["id"]
    client.post(f"/api/payments/{o['number']}/slip?token={o['token']}", {"slip": SimpleUploadedFile("s.png", buf.getvalue(), content_type="image/png")})
    return pid


def age(number, days):
    Order.objects.filter(number=number).update(created_at=timezone.now() - timedelta(days=days))


def test_an_old_order_keeps_the_sale_and_loses_the_customer(client, place, staff_client, settings):
    o = place(note="ฝากป้าแดง").json()
    pid = slip_for(client, o)
    staff_client.post(f"/api/admin/payments/{pid}/confirm", {}, content_type=JSON)
    order = Order.objects.get(number=o["number"])
    order.status, order.line_user_id, order.address_line = "done", "Ucustomer", "99 หมู่ 1"
    order.save()
    Outbox.objects.create(audience="customer", recipient="Ucustomer", kind="paid", text="x", order=order)
    from maehai.coupons.models import Coupon
    CouponRedemption.objects.create(coupon=Coupon.objects.create(code="A", name="a", kind="amount", value=100, starts_at=timezone.now()), order=order, phone=order.phone, discount_satang=100)
    path = Path(PaymentSlip.objects.get().image.path)
    assert path.exists()
    age(o["number"], 365 * 5 + 10)
    call_command("forget_customers", stdout=StringIO())
    order.refresh_from_db()
    assert order.customer_name == "สมชาย ใจดี", "nothing goes before the owner has decided"

    settings.CUSTOMER_DATA_KEEP_YEARS = 5
    call_command("forget_customers", "--dry-run", stdout=(out := StringIO()))
    assert out.getvalue().startswith("1 orders") and path.exists()
    call_command("forget_customers", stdout=StringIO())
    order.refresh_from_db()
    assert not any([order.customer_name, order.phone, order.line_user_id, order.address_line, order.note]) and order.forgotten_at
    assert not path.exists() and not PaymentSlip.objects.get().image and not Outbox.objects.filter(order=order).exists()
    assert CouponRedemption.objects.get().phone == ""
    payment = Payment.objects.get()
    assert payment.status == "confirmed" and payment.amount_satang == 20500 and order.items.count() == 2      # the books stay
    assert client.get(f"/api/orders/{o['number']}", {"token": o["token"]}).status_code == 404
    seen = staff_client.get(f"/api/admin/orders/{o['number']}")
    assert seen.status_code == 200 and seen.json()["forgotten"] is True and "สมชาย" not in seen.content.decode()
    call_command("forget_customers", stdout=(out := StringIO()))
    assert out.getvalue() == ""


def test_what_is_not_forgotten(client, place, staff_client, settings):
    settings.CUSTOMER_DATA_KEEP_YEARS = 5
    young, waiting, owed = (paid_order(place, staff_client)[0] for _ in range(3))
    Order.objects.filter(number=young).update(status="done"); age(young, 365 * 5 - 10)
    age(waiting, 3000)                                                         # paid and never sent: still work to do
    staff_client.post(f"/api/admin/orders/{owed}/status", {"status": "cancelled"}, content_type=JSON); age(owed, 3000)
    assert privacy.due().count() == 0


def test_a_customer_who_asks(place, staff_client):
    mine, other = paid_order(place, staff_client)[0], paid_order(place, staff_client, phone="0899999999")[0]
    Order.objects.update(status="done")
    call_command("forget_customers", "--phone", "081-234-5678", stdout=(out := StringIO()))
    assert out.getvalue().startswith("1 orders")
    assert Order.objects.get(number=mine).phone == "" and Order.objects.get(number=other).phone == "0899999999"
    r = staff_client.get("/api/admin/reports/overview").json()["current"]
    assert r["paid_orders"] == 2 and r["new_customers"] == 1                    # the sale counts, the customer is nobody


def test_years_and_the_29th_of_february():
    assert privacy._years_ago(5, datetime(2028, 2, 29)) == datetime(2023, 2, 28)


# ---------------------------------------------------------------- deploy/backup.sh, with pretend docker and rclone
ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture
def backup(tmp_path):
    tools, remote = tmp_path / "bin", tmp_path / "remote"
    tools.mkdir(); remote.mkdir()
    (tools / "docker").write_text('''#!/bin/bash
case "$*" in
  *pg_dump*) echo "DUMP";;
  *pg_restore*) grep -q DUMP && echo "1; TABLE DATA public orders";;
  *"tar -C"*) tar -C "$FAKE_DATA" -czf - .;;
  *"beat backup"*) echo beat >> "$FAKE_LOG";;
esac
''')
    (tools / "rclone").write_text('''#!/bin/bash
[ -n "$RCLONE_BROKEN" ] && exit 1
case "$1" in
  copy) cp "$2"/* "$3";;
  check) for f in "$2"/*; do cmp "$f" "$3/$(basename "$f")" || exit 1; done;;
  delete) echo "delete $*" >> "$FAKE_LOG.rclone";;
esac
''')
    for f in tools.iterdir():
        f.chmod(0o755)
    (tmp_path / "data").mkdir(); (tmp_path / "data/slip.jpg").write_text("slip")

    def run(env_text="", **env):
        (tmp_path / ".env").write_text(env_text)
        return subprocess.run(["bash", str(ROOT / "deploy/backup.sh"), "14"], capture_output=True, text=True, check=False, env={
            "HOME": str(tmp_path), "PATH": f"{tools}:{os.environ['PATH']}", "BACKUP_DIR": str(tmp_path / "out"), "ENV_FILE": str(tmp_path / ".env"),
            "FAKE_DATA": str(tmp_path / "data"), "FAKE_LOG": str(tmp_path / "log"), **env})
    run.dir, run.beat = tmp_path, lambda: (tmp_path / "log").exists()
    return run


def test_a_backup_on_this_server_only(backup):
    r = backup("BACKUP_REMOTE=            # rclone remote\n")
    assert r.returncode == 0, r.stderr
    assert sorted(p.name.split("-")[0] for p in (backup.dir / "out").iterdir()) == ["db", "media", "private"]
    assert backup.beat() and "NOT copied off this server" in r.stdout


@pytest.mark.skipif(not shutil.which("gpg"), reason="needs gpg")
def test_a_backup_that_leaves_the_server_encrypted(backup):
    secret = "correct-horse-battery-staple"
    settings = f"BACKUP_REMOTE={backup.dir}/remote   # where\nBACKUP_PASSPHRASE={secret}\n"
    r = backup(settings)
    assert r.returncode == 0, r.stderr
    files = sorted((backup.dir / "remote").iterdir())
    assert [f.name.split("-")[0] for f in files] == ["db", "media", "private"] and all(f.suffix == ".gpg" for f in files)
    assert b"DUMP" not in files[0].read_bytes() and secret not in r.stdout + r.stderr
    home = tempfile.mkdtemp(prefix="gpg")                                     # short: the agent's socket has a limit on its path
    back = subprocess.run(["gpg", "--batch", "--pinentry-mode", "loopback", "--passphrase", secret, "--decrypt", str(files[0])], capture_output=True, check=False, env={**os.environ, "GNUPGHOME": home})
    subprocess.run(["gpgconf", "--kill", "gpg-agent"], check=False, env={**os.environ, "GNUPGHOME": home})
    shutil.rmtree(home, ignore_errors=True)
    assert back.stdout == b"DUMP\n"
    assert "--min-age 14d" in (backup.dir / "log.rclone").read_text() and backup.beat()


@pytest.mark.parametrize(("extra", "env"), [("BACKUP_PASSPHRASE=short\n", {}), ("BACKUP_PASSPHRASE=correct-horse-battery-staple\n", {"RCLONE_BROKEN": "1"})])
def test_a_copy_that_does_not_work_is_not_a_backup(backup, extra, env):
    if env and not shutil.which("gpg"):
        pytest.skip("needs gpg")
    r = backup(f"BACKUP_REMOTE={backup.dir}/remote\n{extra}", **env)
    assert r.returncode != 0 and not backup.beat()
