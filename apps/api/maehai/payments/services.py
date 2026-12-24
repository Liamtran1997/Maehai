import hashlib
import re
from datetime import date, timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Case, Exists, F, IntegerField, OuterRef, Q, Subquery, Sum, Value, When
from django.db.models.functions import Coalesce
from django.utils import timezone
from django.utils.module_loading import import_string

from maehai.core import messages as common
from maehai.core.errors import ApiError
from maehai.core.images import STILL, check_image
from maehai.notifications import events as notify
from maehai.orders import services as order_services
from maehai.orders.models import Order, OrderEventKind, OrderStatus

from . import gateways
from . import messages as msg
from .models import (
    MethodSwitch,
    Payment,
    PaymentMethod,
    PaymentSlip,
    PaymentStatus,
    ReceivingAccount,
    Refund,
)
from .promptpay import qr_payload

# What an order is about, most telling first: a slip to look at, then money that arrived, then the newest attempt.
_FIRST = (PaymentStatus.SLIP_SUBMITTED, PaymentStatus.CONFIRMED, PaymentStatus.SHORT, PaymentStatus.SURPLUS)


def main_payment(payments: list[Payment]) -> Payment | None:
    """The attempt to show for an order that may have several."""
    for status in _FIRST:
        for p in payments:
            if p.status == status:
                return p
    return payments[0] if payments else None      # newest first


def _is_live(p: Payment) -> bool:
    """A submitted slip stays live until staff decide, and so does an order that is partly paid. An unpaid QR lives 15 minutes."""
    return p.status in (PaymentStatus.SLIP_SUBMITTED, PaymentStatus.SHORT) or (p.status == PaymentStatus.PENDING and p.expires_at > timezone.now())


def live_payment(order: Order) -> Payment | None:
    p = main_payment(list(order.payments.select_related("receiving_account")))
    return p if p and _is_live(p) else None


def _active_account() -> ReceivingAccount:
    """Locked, so no QR is made for an account in the moment it is being replaced. Whoever waited for that lock finds the old
    account no longer active, and has to look once more."""
    for _ in range(2):
        account = ReceivingAccount.objects.select_for_update().filter(status=ReceivingAccount.Status.ACTIVE).first()
        if account:
            return account
    raise ApiError(503, msg.PROMPTPAY_NOT_SET)


def is_on(method: str) -> bool:
    """Whether the owner offers this way to pay. TrueMoney starts switched off, except in the sandbox."""
    row = MethodSwitch.objects.filter(pk=method).first()
    return row.enabled if row else method == PaymentMethod.PROMPTPAY or gateways.is_sandbox()


def methods_for(order: Order) -> list[str]:
    """The ways to pay this order right now."""
    from . import online

    out = []
    if is_on(PaymentMethod.PROMPTPAY) and ReceivingAccount.objects.filter(status=ReceivingAccount.Status.ACTIVE).exists():
        out.append(PaymentMethod.PROMPTPAY.value)
    if is_on(PaymentMethod.TRUEMONEY) and online.ready_for(order.total_satang):
        out.append(PaymentMethod.TRUEMONEY.value)
    return out


def payload_for(account: ReceivingAccount, amount_satang: int, payment: Payment | None = None) -> str:
    """What goes in the QR. In the sandbox a link to the pretend bank, never a number that takes real money."""
    if gateways.is_sandbox():
        from .sandbox import qr_url
        return qr_url(account, amount_satang, payment)
    return qr_payload(account.promptpay_id, amount_satang)


def lock_for_payment(order: Order) -> tuple[Order, Payment | None]:
    """The order, locked and ready to be paid, with the attempt that is still open. Raises when it cannot be paid."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != OrderStatus.WAITING_PAYMENT or order.total_satang is None:
        raise ApiError(409, msg.NOT_PAYABLE)
    if order.needs_terms:
        raise ApiError(409, common.TERMS_REQUIRED)
    current = live_payment(order)
    if current and current.is_test != gateways.is_sandbox():
        current = None                                       # left over from before the mode was switched
    return order, current


def new_attempt(order: Order, *, method: str, **fields) -> Payment:
    """One way to pay is open at a time."""
    _expire_open(order)
    return Payment.objects.create(order=order, method=method, amount_satang=order.total_satang, is_test=gateways.is_sandbox(),
                                  expires_at=timezone.now() + timedelta(minutes=settings.PAYMENT_WINDOW_MINUTES), **fields)


@transaction.atomic
def start_payment(order: Order) -> Payment:
    """Get the live PromptPay QR for an order, or make a new one. Order must be waiting for payment with a known total."""
    order, current = lock_for_payment(order)
    if current and current.status != PaymentStatus.PENDING:
        return current                                       # a slip is being checked, or part of the money is here

    if not is_on(PaymentMethod.PROMPTPAY):
        raise ApiError(409, msg.METHOD_NOT_OFFERED)
    account = _active_account()
    if current and current.receiving_account_id == account.pk and current.amount_satang == order.total_satang:
        return current
    payment = new_attempt(order, method=PaymentMethod.PROMPTPAY, receiving_account=account)
    payment.qr_payload = payload_for(account, order.total_satang, payment)
    payment.save(update_fields=["qr_payload"])
    return payment


def _expire_open(order: Order, keep: Payment | None = None) -> None:
    order.payments.filter(status=PaymentStatus.PENDING).exclude(pk=keep.pk if keep else None).update(status=PaymentStatus.EXPIRED)


def lock_both(payment: Payment) -> tuple[Order, Payment]:
    """The order first, then the payment: every path takes the two locks in this order."""
    order = Order.objects.select_for_update().get(pk=payment.order_id)
    return order, Payment.objects.select_for_update().get(pk=payment.pk)


@transaction.atomic
def submit_slip(payment: Payment, file) -> Payment:
    """The customer says they have paid this QR. It may have run out, its account may have been replaced and the order may be
    cancelled: the money is real all the same, so the slip is taken and stays with the attempt it belongs to."""
    check_image(file, max_bytes=settings.SLIP_MAX_BYTES, too_big=msg.SLIP_TOO_BIG(max_mb=settings.SLIP_MAX_BYTES // (1024 * 1024)),
                allowed=STILL, wrong_type=msg.SLIP_TYPES)
    order, payment = lock_both(payment)
    if payment.method != PaymentMethod.PROMPTPAY or payment.status in (PaymentStatus.CONFIRMED, PaymentStatus.SURPLUS):
        raise ApiError(409, msg.PAYMENT_CLOSED)
    file.seek(0)
    digest = hashlib.sha256(file.read()).hexdigest()
    file.seek(0)
    PaymentSlip.objects.create(payment=payment, image=file, sha256=digest)
    payment.slip_submitted_at = timezone.now()
    payment.status = PaymentStatus.SLIP_SUBMITTED
    payment.reject_reason = ""
    payment.save()
    _expire_open(order, keep=payment)
    order_services.log(order, OrderEventKind.SLIP_SUBMITTED, amount_satang=payment.amount_satang)

    result = import_string(settings.SLIP_VERIFIER)().verify(payment)
    if result.ok is True:
        return confirm(payment, actor="slip-verifier")
    if result.ok is False:
        return reject(payment, actor="slip-verifier", reason=result.detail or "")
    notify.slip_submitted(order, payment.amount_satang)  # a person has to look at it
    return payment


def used_by(slip: PaymentSlip | None, transaction_ref: str = "") -> str | None:
    """The number of the order that this picture or this transaction already paid for."""
    match = Q(pk__in=[])
    if slip and slip.sha256:
        match |= Q(used=True, sha256=slip.sha256)
    if transaction_ref:
        match |= Q(transaction_ref=transaction_ref)
    other = PaymentSlip.objects.filter(match).exclude(pk=slip.pk if slip else None).select_related("payment__order").first()
    return other.payment.order.number if other else None


def _use_slip(payment: Payment, transaction_ref: str) -> None:
    """Marks the newest slip as spent. The database refuses a second use, also when two people confirm at the same moment."""
    slip = payment.last_slip
    if slip and slip.used:
        slip = None                                          # it paid the first part; this is about the rest
    if slip is None and not transaction_ref:
        return                                               # confirmed from the bank app, without a slip
    order = used_by(slip, transaction_ref)
    if order is None:
        slip = slip or PaymentSlip(payment=payment)
        slip.used, slip.transaction_ref = True, transaction_ref or slip.transaction_ref
        try:
            with transaction.atomic():
                slip.save()
            return
        except IntegrityError:
            order = used_by(slip, transaction_ref) or ""
    raise ApiError(409, msg.SLIP_ALREADY_USED(order=order))


@transaction.atomic
def confirm(payment: Payment, actor: str, *, received_satang: int | None = None, transaction_ref: str = "", blocked_ok: bool = False,
            by_gateway: bool = False) -> Payment:
    """Staff found the money in the bank, or the payment service says it was paid (by_gateway). Idempotent.

    received_satang: everything that arrived for this attempt so far (None = exactly what was asked).
    The order is paid when that is enough. Too little: the order keeps waiting for the rest. The order was cancelled or paid
    already: the money is recorded and shows as owed back, it is never refused."""
    order, payment = lock_both(payment)
    if payment.status in (PaymentStatus.CONFIRMED, PaymentStatus.SURPLUS):
        return payment
    if not by_gateway and payment.method != PaymentMethod.PROMPTPAY:
        raise ApiError(409, msg.GATEWAY_DECIDES)
    if not by_gateway and payment.status in (PaymentStatus.REJECTED, PaymentStatus.EXPIRED) and payment.slip_submitted_at is None:
        raise ApiError(409, msg.NO_SLIP)
    account = payment.receiving_account
    if account and account.status == ReceivingAccount.Status.BLOCKED and not blocked_ok:
        raise ApiError(403, msg.ACCOUNT_IS_BLOCKED)
    _use_slip(payment, re.sub(r"[^A-Z0-9]", "", transaction_ref.upper()))      # spaces and dashes are not part of a number

    waiting = order.status == OrderStatus.WAITING_PAYMENT
    needed = order.total_satang if waiting else payment.amount_satang      # the fee may have changed since the QR was made
    payment.amount_satang = needed
    payment.received_satang = needed if received_satang is None else received_satang
    payment.confirmed_at = timezone.now()
    payment.decided_by = actor
    if not waiting:
        payment.status = PaymentStatus.SURPLUS
    elif payment.received_satang < needed:
        payment.status = PaymentStatus.SHORT
        payment.qr_payload = _qr_for_the_rest(payment)
    else:
        payment.status = PaymentStatus.CONFIRMED
    payment.save()
    _expire_open(order, keep=payment)

    if payment.status == PaymentStatus.CONFIRMED:
        order_services.change_status(order, OrderStatus.PAID, actor=actor, system=True)
        notify.payment_confirmed(order)
        if by_gateway:
            notify.paid_online(order)                        # nobody checked a slip, so nobody knows yet that there is something to pack
    elif payment.status == PaymentStatus.SHORT:
        order_services.log(order, OrderEventKind.PAYMENT_SHORT, actor=actor, amount_satang=payment.received_satang, missing_satang=needed - payment.received_satang)
        notify.payment_short(order, payment.received_satang, needed - payment.received_satang)
    else:
        order_services.log(order, OrderEventKind.PAYMENT_SURPLUS, actor=actor, amount_satang=payment.received_satang)
    return payment


def _qr_for_the_rest(payment: Payment) -> str:
    """Into the same account, so one attempt never has money in two places. Empty when that account was replaced."""
    account = payment.receiving_account
    if account is None or account.status != ReceivingAccount.Status.ACTIVE:
        return ""
    return payload_for(account, payment.amount_satang - payment.received_satang, payment)


@transaction.atomic
def reject(payment: Payment, actor: str, reason: str) -> Payment:
    order, payment = lock_both(payment)
    if payment.status != PaymentStatus.SLIP_SUBMITTED:
        raise ApiError(409, msg.NOT_WAITING_FOR_REVIEW)
    # A refused second slip leaves what arrived before as it was.
    payment.status = PaymentStatus.SHORT if payment.received_satang else PaymentStatus.REJECTED
    payment.decided_by = actor
    payment.reject_reason = reason[:200]
    payment.save()
    order_services.log(order, OrderEventKind.PAYMENT_REJECTED, reason[:200], actor=actor)
    notify.slip_rejected(order, reason[:200])
    return payment


def _in_this_mode():
    """Once the shop is live, what was tried out in the sandbox is no work for anybody."""
    return Payment.objects.all() if gateways.is_sandbox() else Payment.objects.filter(is_test=False)


def awaiting_review():
    """Slips a customer sent that nobody has checked yet. The dashboard counts them and the order list filters on them."""
    return _in_this_mode().filter(status=PaymentStatus.SLIP_SUBMITTED)


def awaiting_refund():
    """Payments with money that has to go back, however old, with `due_satang`: how much. The one place that says what is owed:
    everything for a cancelled order or one that was paid already, and what is over when somebody paid too much."""
    received = Coalesce("received_satang", "amount_satang")
    cancelled = Q(order__status=OrderStatus.CANCELLED)
    owed = Case(
        When(status=PaymentStatus.SURPLUS, then=received),
        When(cancelled & Q(status__in=[PaymentStatus.CONFIRMED, PaymentStatus.SHORT]), then=received),
        # A top-up slip is still being checked: what came before is owed only once that is decided.
        When(status=PaymentStatus.CONFIRMED, then=received - F("amount_satang")),
        default=Value(0), output_field=IntegerField())
    settled = Subquery(Refund.objects.filter(payment=OuterRef("pk")).order_by().values("payment").annotate(s=Sum("owed_satang")).values("s"))
    return _in_this_mode().annotate(due_satang=owed - Coalesce(settled, 0)).filter(due_satang__gt=0)


@transaction.atomic
def record_refund(order: Order, *, amount_satang: int, paid_on: date, method: str, reference: str, note: str, actor: str,
                  payment_id: int | None = None) -> Refund:
    order = Order.objects.select_for_update().get(pk=order.pk)
    due = awaiting_refund().filter(order=order)
    payment = (due.filter(pk=payment_id) if payment_id else due).order_by("id").first()
    if payment is None:
        raise ApiError(409, msg.NOTHING_TO_REFUND)
    if amount_satang > payment.due_satang:
        raise ApiError(422, msg.REFUND_TOO_MUCH)
    if amount_satang < payment.due_satang and not note.strip():
        raise ApiError(422, msg.PARTIAL_REFUND_NEEDS_REASON)
    if not timezone.localdate(payment.confirmed_at) <= paid_on <= timezone.localdate():
        raise ApiError(422, msg.BAD_REFUND_DATE)
    refund = Refund.objects.create(payment=payment, amount_satang=amount_satang, owed_satang=payment.due_satang, paid_on=paid_on,
                                   method=method, reference=reference.strip(), note=note.strip(), recorded_by=actor)
    order_services.log(order, OrderEventKind.REFUNDED, actor=actor, amount_satang=amount_satang)
    return refund


def with_waiting_slip():
    return Exists(awaiting_review().filter(order=OuterRef("pk")))
