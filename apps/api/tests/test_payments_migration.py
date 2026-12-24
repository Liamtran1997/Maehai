"""Payments written before accounts and slips had their own tables keep their slip, their money and their refund."""
import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.utils import timezone

pytestmark = pytest.mark.django_db(transaction=True)
BEFORE, AFTER = [("payments", "0005_english_names")], [("payments", "0008_drop_old_slip_field")]


def go(target):
    executor = MigrationExecutor(connection)
    executor.migrate(target)
    return MigrationExecutor(connection).loader.project_state(target).apps


@pytest.fixture
def old(seeded, place):
    from maehai.payments.models import ReceivingAccount

    numbers = [place().json()["number"] for _ in range(3)]
    ReceivingAccount.objects.all().delete()
    apps = go(BEFORE)
    yield apps, numbers
    go(MigrationExecutor(connection).loader.graph.leaf_nodes())


@pytest.mark.parametrize(("setting", "kind"), [("081-234-5678", "phone"), ("1101700230708", "national_id"), ("12345", None), ("", None)])
def test_old_payments_come_along(old, settings, setting, kind):
    settings.PROMPTPAY_ID = setting
    apps, numbers = old
    Order, Payment, Refund = apps.get_model("orders", "Order"), apps.get_model("payments", "Payment"), apps.get_model("payments", "Refund")
    ids = {}
    for n, (status, slip) in zip(numbers, [("confirmed", "slips/a.png"), ("slip_submitted", "slips/b.png"), ("pending", "")], strict=True):
        ids[status] = Payment.objects.create(order=Order.objects.get(number=n), amount_satang=20500, status=status, slip=slip, expires_at=timezone.now()).pk
    Refund.objects.create(payment_id=ids["confirmed"], amount_satang=20000, note="fee", paid_on=timezone.localdate(), method="cash", recorded_by="owner")

    apps = go(AFTER)
    Payment, Slip, Account = (apps.get_model("payments", m) for m in ("Payment", "PaymentSlip", "ReceivingAccount"))
    assert sorted(Slip.objects.values_list("payment_id", "image", "used")) == sorted([(ids["confirmed"], "slips/a.png", True), (ids["slip_submitted"], "slips/b.png", False)])
    assert Payment.objects.get(pk=ids["confirmed"]).received_satang == 20500 and Payment.objects.get(pk=ids["pending"]).received_satang is None
    assert apps.get_model("payments", "Refund").objects.get().owed_satang == 20500           # settled then, still settled now
    assert list(Account.objects.values_list("id_type", "status")) == ([(kind, "active")] if kind else [])
    assert Payment.objects.filter(receiving_account=None).count() == (0 if kind else 3)

    assert go(BEFORE).get_model("payments", "Payment").objects.get(pk=ids["slip_submitted"]).slip == "slips/b.png"
