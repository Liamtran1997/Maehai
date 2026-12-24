from datetime import date, timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.module_loading import import_string
from promptpay import qrcode

from maehai.core import messages as common
from maehai.core.errors import ApiError
from maehai.notifications import events as notify
from maehai.orders import services as order_services
from maehai.orders.models import Order, OrderEventKind, OrderStatus

from . import messages as msg
from .models import Payment, PaymentStatus, Refund

ALLOWED_SLIP_TYPES = {"image/jpeg", "image/png", "image/webp"}


def expire_pending(order: Order) -> None:
    order.payments.filter(status=PaymentStatus.PENDING).update(status=PaymentStatus.EXPIRED)


def _is_live(p: Payment) -> bool:
    """A submitted slip stays live until staff decide, however long that takes. An unpaid QR lives 15 minutes."""
    return p.status == PaymentStatus.SLIP_SUBMITTED or (p.status == PaymentStatus.PENDING and p.expires_at > timezone.now())


@transaction.atomic
def start_payment(order: Order) -> Payment:
    """Get the live QR for an order, or make a new one. Order must be waiting for payment with a known total."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status != OrderStatus.WAITING_PAYMENT or order.total_satang is None:
        raise ApiError(409, msg.NOT_PAYABLE)
    if order.needs_terms:
        raise ApiError(409, common.TERMS_REQUIRED)
    if not settings.PROMPTPAY_ID:
        raise ApiError(503, msg.PROMPTPAY_NOT_SET)

    for p in order.payments.filter(status__in=[PaymentStatus.PENDING, PaymentStatus.SLIP_SUBMITTED]):
        if _is_live(p) and p.amount_satang == order.total_satang:
            return p
        if p.status == PaymentStatus.PENDING:
            p.status = PaymentStatus.EXPIRED
            p.save(update_fields=["status"])

    return Payment.objects.create(
        order=order,
        amount_satang=order.total_satang,
        qr_payload=qrcode.generate_payload(settings.PROMPTPAY_ID, order.total_satang / 100),
        expires_at=timezone.now() + timedelta(minutes=settings.PAYMENT_WINDOW_MINUTES),
    )


def _check_slip(file) -> None:
    if file.content_type not in ALLOWED_SLIP_TYPES:
        raise ApiError(422, msg.SLIP_TYPES)
    if file.size > settings.SLIP_MAX_BYTES:
        raise ApiError(422, msg.SLIP_TOO_BIG(max_mb=settings.SLIP_MAX_BYTES // (1024 * 1024)))


@transaction.atomic
def submit_slip(payment: Payment, file) -> Payment:
    _check_slip(file)
    payment = Payment.objects.select_for_update().select_related("order").get(pk=payment.pk)
    if payment.status not in (PaymentStatus.PENDING, PaymentStatus.SLIP_SUBMITTED):
        raise ApiError(409, msg.PAYMENT_CLOSED)
    payment.slip = file
    payment.slip_submitted_at = timezone.now()
    payment.status = PaymentStatus.SLIP_SUBMITTED
    payment.save()
    order_services.log(payment.order, OrderEventKind.SLIP_SUBMITTED, amount_satang=payment.amount_satang)

    result = import_string(settings.SLIP_VERIFIER)().verify(payment)
    if result.ok is True:
        return confirm(payment, actor="slip-verifier")
    if result.ok is False:
        return reject(payment, actor="slip-verifier", reason=result.detail or "")
    notify.slip_submitted(payment.order, payment.amount_satang)  # a person has to look at it
    return payment


@transaction.atomic
def confirm(payment: Payment, actor: str) -> Payment:
    """Idempotent. Marks the payment confirmed and the order paid."""
    payment = Payment.objects.select_for_update().select_related("order").get(pk=payment.pk)
    if payment.status == PaymentStatus.CONFIRMED:
        return payment
    if payment.status in (PaymentStatus.REJECTED, PaymentStatus.EXPIRED) and payment.slip_submitted_at is None:
        raise ApiError(409, msg.NO_SLIP)
    order = Order.objects.select_for_update().get(pk=payment.order_id)
    if order.status != OrderStatus.WAITING_PAYMENT:
        raise ApiError(409, msg.ORDER_NOT_WAITING)
    if payment.amount_satang != order.total_satang:
        raise ApiError(409, msg.AMOUNT_MISMATCH)
    payment.status = PaymentStatus.CONFIRMED
    payment.confirmed_at = timezone.now()
    payment.decided_by = actor
    payment.save()
    order_services.change_status(order, OrderStatus.PAID, actor=actor, system=True)
    notify.payment_confirmed(order)
    return payment


@transaction.atomic
def reject(payment: Payment, actor: str, reason: str) -> Payment:
    payment = Payment.objects.select_for_update().select_related("order").get(pk=payment.pk)
    if payment.status != PaymentStatus.SLIP_SUBMITTED:
        raise ApiError(409, msg.NOT_WAITING_FOR_REVIEW)
    payment.status = PaymentStatus.REJECTED
    payment.decided_by = actor
    payment.reject_reason = reason[:200]
    payment.save()
    order_services.log(payment.order, OrderEventKind.PAYMENT_REJECTED, reason[:200], actor=actor)
    notify.slip_rejected(payment.order, reason[:200])
    return payment


def awaiting_review():
    """Slips a customer sent that nobody has checked yet. The dashboard counts them and the order list filters on them."""
    return Payment.objects.filter(status=PaymentStatus.SLIP_SUBMITTED)


def awaiting_refund():
    """Payments kept for orders that were cancelled, with no refund recorded yet, however long ago."""
    return Payment.objects.filter(status=PaymentStatus.CONFIRMED, order__status=OrderStatus.CANCELLED, refund__isnull=True)


@transaction.atomic
def record_refund(order: Order, *, amount_satang: int, paid_on: date, method: str, reference: str, note: str, actor: str) -> Refund:
    order = Order.objects.select_for_update().get(pk=order.pk)
    payment = order.payments.filter(status=PaymentStatus.CONFIRMED).first()
    if order.status != OrderStatus.CANCELLED or payment is None:
        raise ApiError(409, msg.NOTHING_TO_REFUND)
    if Refund.objects.filter(payment=payment).exists():
        raise ApiError(409, msg.ALREADY_REFUNDED)
    if amount_satang > payment.amount_satang:
        raise ApiError(422, msg.REFUND_TOO_MUCH)
    if amount_satang < payment.amount_satang and not note.strip():
        raise ApiError(422, msg.PARTIAL_REFUND_NEEDS_REASON)
    if not timezone.localdate(payment.confirmed_at) <= paid_on <= timezone.localdate():
        raise ApiError(422, msg.BAD_REFUND_DATE)
    refund = Refund.objects.create(payment=payment, amount_satang=amount_satang, paid_on=paid_on, method=method,
                                   reference=reference.strip(), note=note.strip(), recorded_by=actor)
    order_services.log(order, OrderEventKind.REFUNDED, actor=actor, amount_satang=amount_satang)
    return refund
