import uuid
from pathlib import Path

from django.db import models
from django.db.models import Q

from maehai.core.storage import private_storage
from maehai.orders.models import Order

from .gateways.base import GatewayFailure
from .promptpay import PromptPayIdType


def slip_path(instance, filename: str) -> str:
    """slips/<year>/<month>/<random>.<ext>. Unguessable name: slips show bank details, so never keep the customer's filename."""
    from django.utils import timezone

    now = timezone.now()
    return f"slips/{now:%Y}/{now:%m}/{uuid.uuid4().hex}{Path(filename).suffix.lower()[:5]}"


class PaymentMethod(models.TextChoices):
    PROMPTPAY = "promptpay", "PromptPay"
    TRUEMONEY = "truemoney", "TrueMoney Wallet"


class MethodSwitch(models.Model):
    """Whether customers are offered a way to pay. No row = the default (services.is_on)."""

    method = models.CharField(max_length=20, choices=PaymentMethod.choices, primary_key=True)
    enabled = models.BooleanField()


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Waiting for payment"
    SLIP_SUBMITTED = "slip_submitted", "Slip to check"
    CONFIRMED = "confirmed", "Confirmed"
    SHORT = "short", "Too little arrived"          # the rest is still to come, or this goes back
    SURPLUS = "surplus", "Arrived but not needed"   # the order was cancelled or already paid: it goes back
    REJECTED = "rejected", "Refused"
    FAILED = "failed", "Did not go through"         # TrueMoney only: declined, not enough money…
    EXPIRED = "expired", "Expired"


class ReceivingAccount(models.Model):
    """Where customers' money goes. A QR cannot be called back once a customer has it, so an account that is replaced is
    watched for a while instead of being forgotten (docs/specs/payments.md, part 5). The number of an account never changes:
    another number is another account."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Not in use yet"
        ACTIVE = "active", "In use"
        RETIRING = "retiring", "Replaced, still watched"
        BLOCKED = "blocked", "Stopped in an emergency"
        CLOSED = "closed", "Closed"

    id_type = models.CharField(max_length=12, choices=PromptPayIdType.choices)
    promptpay_id = models.CharField(max_length=13)
    bank = models.CharField(max_length=60, blank=True)
    account_name = models.CharField(max_length=120, blank=True, help_text="As the customer's bank app shows it")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    name_checked_at = models.DateTimeField(null=True, blank=True, help_text="Somebody scanned the test QR and the name was right")
    activated_at = models.DateTimeField(null=True, blank=True)
    retired_at = models.DateTimeField(null=True, blank=True)
    created_by = models.CharField(max_length=150, blank=True)
    activated_by = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(fields=["status"], condition=Q(status="active"), name="one_active_receiving_account"),
            models.UniqueConstraint(fields=["promptpay_id", "bank"], condition=~Q(status="closed"), name="receiving_account_once"),
        ]

    @property
    def last4(self) -> str:
        return self.promptpay_id[-4:]

    def __str__(self) -> str:
        return f"{self.bank or 'PromptPay'} ··{self.last4}"


class Payment(models.Model):
    """One attempt to pay an order: a PromptPay QR into one account, or one TrueMoney charge. The amount is fixed when it starts."""

    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="payments")
    method = models.CharField(max_length=20, choices=PaymentMethod.choices, default=PaymentMethod.PROMPTPAY)
    is_test = models.BooleanField(default=False, help_text="Made in the sandbox: no money moved, never counted as sales")
    receiving_account = models.ForeignKey(ReceivingAccount, on_delete=models.PROTECT, null=True, blank=True, related_name="payments")
    amount_satang = models.PositiveIntegerField()
    received_satang = models.PositiveIntegerField(null=True, blank=True, help_text="What really arrived, once staff have looked")
    status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    qr_payload = models.TextField(blank=True)
    expires_at = models.DateTimeField()
    slip_submitted_at = models.DateTimeField(null=True, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    # Paid through a service (online.py)
    provider_ref = models.CharField(max_length=80, blank=True, help_text="The charge at the payment service")
    provider_final = models.BooleanField(default=False, help_text="The service has given its last word")
    provider_checked_at = models.DateTimeField(null=True, blank=True)
    pay_url = models.CharField(max_length=500, blank=True)
    fee_satang = models.PositiveIntegerField(null=True, blank=True)
    failure = models.CharField(max_length=20, blank=True, choices=GatewayFailure.choices)
    decided_by = models.CharField(max_length=80, blank=True)
    reject_reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount_satang__gt=0), name="payment_amount_positive"),
            # At most one confirmed payment per order: a paid order can never be paid twice.
            models.UniqueConstraint(fields=["order"], condition=Q(status="confirmed"), name="one_confirmed_payment_per_order"),
            models.UniqueConstraint(fields=["provider_ref"], condition=~Q(provider_ref=""), name="one_payment_per_charge"),
        ]

    @property
    def last_slip(self) -> "PaymentSlip | None":
        return max((s for s in self.slips.all() if s.image), key=lambda s: s.pk, default=None)


class PaymentSlip(models.Model):
    """Proof of one transfer. A second slip never replaces the first. Once it has paid for something it is used up:
    neither the same picture nor the same transaction number can pay for anything else."""

    payment = models.ForeignKey(Payment, on_delete=models.CASCADE, related_name="slips")
    image = models.ImageField(upload_to=slip_path, blank=True, storage=private_storage)  # never public, either backend
    sha256 = models.CharField(max_length=64, blank=True, db_index=True)
    transaction_ref = models.CharField(max_length=60, blank=True, help_text="The bank's transaction number, typed from the slip")
    used = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(fields=["sha256"], condition=Q(used=True) & ~Q(sha256=""), name="slip_picture_used_once"),
            models.UniqueConstraint(fields=["transaction_ref"], condition=~Q(transaction_ref=""), name="transaction_ref_used_once"),
        ]


class RefundReason(models.TextChoices):
    """Why money has to go back. Worked out, never stored."""

    CANCELLED = "cancelled", "The order was cancelled"
    OVERPAID = "overpaid", "The customer paid too much"
    SURPLUS = "surplus", "It arrived when the order no longer needed it"


class Refund(models.Model):
    """The shop's own record that it gave money back. No money moves from here. Settles what was owed at that moment, in full,
    even when less went back (then the note says why)."""

    class Method(models.TextChoices):
        TRANSFER = "transfer", "Bank transfer"
        CASH = "cash", "Cash"
        GATEWAY = "gateway", "Through the payment service"
        OTHER = "other", "Other"

    payment = models.ForeignKey(Payment, on_delete=models.PROTECT, related_name="refunds")
    amount_satang = models.PositiveIntegerField()
    owed_satang = models.PositiveIntegerField(help_text="What was owed when this was recorded")
    paid_on = models.DateField()
    method = models.CharField(max_length=10, choices=Method.choices)
    reference = models.CharField(max_length=100, blank=True, help_text="Bank transaction number")
    note = models.CharField(max_length=200, blank=True, help_text="Required when less than the full amount went back")
    recorded_by = models.CharField(max_length=80)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(amount_satang__gt=0), name="refund_amount_positive")]


class ProviderEvent(models.Model):
    """Every webhook that was really signed by the payment service, as it came. For when somebody disagrees later."""

    event_id = models.CharField(max_length=80, unique=True)
    charge_id = models.CharField(max_length=80, db_index=True)
    body = models.TextField()
    is_test = models.BooleanField(default=False)
    received_at = models.DateTimeField(auto_now_add=True)
    handled_at = models.DateTimeField(null=True, blank=True)


class SandboxCharge(models.Model):
    """What the pretend TrueMoney (gateways/fake.py) knows."""

    charge_id = models.CharField(max_length=80, unique=True)
    key = models.CharField(max_length=80, unique=True)
    amount_satang = models.PositiveIntegerField()
    description = models.CharField(max_length=100)
    return_url = models.CharField(max_length=500)
    status = models.CharField(max_length=12, default="pending")
    failure = models.CharField(max_length=20, blank=True)
    expires_at = models.DateTimeField()
    webhook_at = models.DateTimeField(null=True, blank=True, help_text="Send the webhook at this moment")


class SandboxTransfer(models.Model):
    """What the pretend bank (sandbox.py) sent."""

    payment = models.ForeignKey(Payment, on_delete=models.CASCADE, null=True, related_name="+")
    account = models.ForeignKey(ReceivingAccount, on_delete=models.CASCADE, related_name="+")
    amount_satang = models.PositiveIntegerField()
    reference = models.CharField(max_length=40, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
