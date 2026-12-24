"""Slips get their own rows, and the PromptPay number from the server's settings becomes the first account."""
import re

from django.conf import settings
from django.db import migrations
from django.db.models import F
from django.utils import timezone


def _is_real(digits: str) -> bool:
    if len(digits) == 10:
        return re.fullmatch(r"0[689]\d{8}", digits) is not None
    if not re.fullmatch(r"\d{13}", digits):
        return False
    return int(digits[12]) == (11 - sum(int(d) * (13 - i) for i, d in enumerate(digits[:12])) % 11) % 10


def forwards(apps, schema_editor):
    Payment, PaymentSlip, Refund, Account = (apps.get_model("payments", m) for m in ("Payment", "PaymentSlip", "Refund", "ReceivingAccount"))
    # No fingerprint for old pictures: that would mean reading every file, and each has already been checked by a person.
    PaymentSlip.objects.bulk_create([
        PaymentSlip(payment_id=p.pk, image=p.slip.name, used=p.status == "confirmed") for p in Payment.objects.exclude(slip="").iterator()])
    Payment.objects.filter(status="confirmed").update(received_satang=F("amount_satang"))
    for r in Refund.objects.select_related("payment"):
        Refund.objects.filter(pk=r.pk).update(owed_satang=r.payment.amount_satang)      # each settled the whole payment

    digits = re.sub(r"[\s-]", "", settings.PROMPTPAY_ID)
    if _is_real(digits):
        now = timezone.now()
        kind = "phone" if len(digits) == 10 else "tax_id" if digits.startswith("0") else "national_id"
        account = Account.objects.create(id_type=kind, promptpay_id=digits, status="active", activated_at=now, name_checked_at=now,
                                         created_by="system", activated_by="system")
        Payment.objects.update(receiving_account=account)


def backwards(apps, schema_editor):
    Payment, PaymentSlip = apps.get_model("payments", "Payment"), apps.get_model("payments", "PaymentSlip")
    for s in PaymentSlip.objects.exclude(image="").order_by("id"):                      # the newest wins
        Payment.objects.filter(pk=s.payment_id).update(slip=s.image.name)


class Migration(migrations.Migration):

    dependencies = [("payments", "0006_accounts_and_slips")]

    operations = [migrations.RunPython(forwards, backwards)]
