"""Changing where the money goes. The most sensitive switch in the shop: whoever moves it receives every sale.
Rules: docs/specs/payments.md, part 5."""
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from maehai.core.errors import ApiError
from maehai.notifications import events as notify

from . import messages as msg
from .models import Payment, PaymentStatus, ReceivingAccount
from .promptpay import clean_id

S = ReceivingAccount.Status
TEST_SATANG = 100


def listed():
    """Every account that still matters, with the slips that wait on it."""
    return ReceivingAccount.objects.annotate(slips_waiting=Count("payments", filter=Q(payments__status=PaymentStatus.SLIP_SUBMITTED))) \
        .order_by("-activated_at", "-id")


def close_from(account: ReceivingAccount):
    """When a replaced account may be closed: until then customers may still pay a QR they saved."""
    return account.retired_at + timedelta(days=settings.ACCOUNT_WATCH_DAYS) if account.retired_at else None


def add(*, id_type: str, promptpay_id: str, bank: str, account_name: str, actor: str) -> ReceivingAccount:
    try:
        with transaction.atomic():
            return ReceivingAccount.objects.create(id_type=id_type, promptpay_id=clean_id(id_type, promptpay_id), bank=bank.strip(),
                                                   account_name=account_name.strip(), created_by=actor)
    except IntegrityError:
        raise ApiError(409, msg.ACCOUNT_EXISTS) from None


def describe(account: ReceivingAccount, *, bank: str, account_name: str) -> ReceivingAccount:
    """Fills in what the first account, made from the server's settings, does not have. What is there stays as it is."""
    account.bank, account.account_name = account.bank or bank.strip(), account.account_name or account_name.strip()
    try:
        with transaction.atomic():
            account.save(update_fields=["bank", "account_name"])
    except IntegrityError:
        raise ApiError(409, msg.ACCOUNT_EXISTS) from None
    return account


def _locked(account: ReceivingAccount) -> ReceivingAccount:
    return ReceivingAccount.objects.select_for_update().get(pk=account.pk)


@transaction.atomic
def name_checked(account: ReceivingAccount) -> ReceivingAccount:
    account = _locked(account)
    if account.status in (S.BLOCKED, S.CLOSED):
        raise ApiError(409, msg.ACCOUNT_CANNOT_BE_USED)
    account.name_checked_at = timezone.now()
    account.save(update_fields=["name_checked_at"])
    return account


def _call_back_qrs(account: ReceivingAccount, *, urgent: bool) -> None:
    """Nobody is shown a QR of this account again, and customers who hold one and are on LINE are told. Slips that were sent stay."""
    open_qrs = account.payments.filter(status=PaymentStatus.PENDING)
    orders = [p.order for p in open_qrs.filter(expires_at__gt=timezone.now()).select_related("order")]
    open_qrs.update(status=PaymentStatus.EXPIRED)
    account.payments.filter(status=PaymentStatus.SHORT).update(qr_payload="")
    for order in orders:
        notify.qr_replaced(order, urgent=urgent)


@transaction.atomic
def activate(account: ReceivingAccount, *, actor: str) -> tuple[ReceivingAccount, ReceivingAccount | None]:
    """Everything at once: the old account steps back, its open QRs end, the new one takes over. Returns (new, old)."""
    # Both rows, in one order, so two switches at the same moment queue up instead of blocking each other.
    rows = {a.pk: a for a in ReceivingAccount.objects.select_for_update().filter(Q(pk=account.pk) | Q(status=S.ACTIVE)).order_by("pk")}
    account = rows.pop(account.pk)
    if account.status == S.ACTIVE:
        raise ApiError(409, msg.ACCOUNT_ALREADY_ACTIVE)
    if account.status not in (S.DRAFT, S.RETIRING):
        raise ApiError(409, msg.ACCOUNT_CANNOT_BE_USED)
    if account.name_checked_at is None:
        raise ApiError(409, msg.ACCOUNT_NAME_NOT_CHECKED)
    old = next(iter(rows.values()), None)
    now = timezone.now()
    if old:
        old.status, old.retired_at = S.RETIRING, now
        old.save(update_fields=["status", "retired_at"])
        _call_back_qrs(old, urgent=False)
    account.status, account.activated_at, account.activated_by, account.retired_at = S.ACTIVE, now, actor, None
    try:
        with transaction.atomic():
            account.save()
    except IntegrityError:                                    # somebody switched to a third account in between
        raise ApiError(409, msg.ACCOUNT_ALREADY_ACTIVE) from None
    notify.account_changed(account, old, actor)
    return account, old


@transaction.atomic
def block(account: ReceivingAccount, *, actor: str) -> ReceivingAccount:
    """The account is frozen or in the wrong hands: stop now, even if there is no other account to take over."""
    account = _locked(account)
    if account.status not in (S.ACTIVE, S.RETIRING):
        raise ApiError(409, msg.ACCOUNT_CANNOT_BE_USED)
    account.status, account.retired_at = S.BLOCKED, timezone.now()
    account.save(update_fields=["status", "retired_at"])
    _call_back_qrs(account, urgent=True)
    notify.account_blocked(account, actor)
    return account


@transaction.atomic
def close(account: ReceivingAccount) -> ReceivingAccount:
    account = _locked(account)
    if account.status not in (S.RETIRING, S.BLOCKED):
        raise ApiError(409, msg.ACCOUNT_CANNOT_BE_USED)
    waiting = account.payments.filter(status=PaymentStatus.SLIP_SUBMITTED).count()
    if waiting:
        raise ApiError(409, msg.ACCOUNT_HAS_SLIPS(count=waiting))
    if account.status == S.RETIRING and timezone.now() < close_from(account):
        raise ApiError(409, msg.ACCOUNT_STILL_WATCHED(days=settings.ACCOUNT_WATCH_DAYS))
    account.status = S.CLOSED
    account.save(update_fields=["status"])
    return account


@transaction.atomic
def delete(account: ReceivingAccount) -> None:
    account = _locked(account)
    if account.status != S.DRAFT or Payment.objects.filter(receiving_account=account).exists():
        raise ApiError(409, msg.ACCOUNT_IN_USE)
    account.delete()


def changed_lately() -> ReceivingAccount | None:
    """For the notice every back office screen shows for a day, so a switch nobody expected is noticed."""
    since = timezone.now() - timedelta(hours=24)
    replaced = ReceivingAccount.objects.filter(retired_at__gte=since).exists()
    return ReceivingAccount.objects.filter(status=S.ACTIVE, activated_at__gte=since).first() if replaced else None
