"""Payments that a service confirms by itself (TrueMoney). Nobody checks a slip: the service is asked, and only its own answer
counts. A webhook, the customer coming back and the job that runs every minute all end in sync()."""
import logging
from datetime import timedelta

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from maehai.core.errors import ApiError
from maehai.notifications.texts import order_url
from maehai.orders.models import Order

from . import gateways, services
from . import messages as msg
from .gateways.base import Charge, ChargeStatus, GatewayError, GatewayFailure
from .models import Payment, PaymentMethod, PaymentStatus, ProviderEvent

log = logging.getLogger(__name__)
ASK_AGAIN = timedelta(seconds=5)          # at most one question per payment in this time, however many pages are open
GIVE_UP = timedelta(days=8)               # a charge is final long before this
DOWN = "truemoney-down"


def ready_for(amount_satang: int | None) -> bool:
    gateway = gateways.truemoney()
    return gateway is not None and amount_satang is not None and gateway.min_satang <= amount_satang <= gateway.max_satang and not cache.get(DOWN)


def start(order: Order) -> Payment:
    """The page where the customer agrees to pay with TrueMoney. The service is called outside the lock: it can be slow."""
    gateway = gateways.truemoney()
    if gateway is None or not services.is_on(PaymentMethod.TRUEMONEY):
        raise ApiError(409, msg.METHOD_NOT_OFFERED)
    with transaction.atomic():
        order, current = services.lock_for_payment(order)
        if current and (current.status != PaymentStatus.PENDING or (current.method == PaymentMethod.TRUEMONEY and current.amount_satang == order.total_satang)):
            return current
        if not gateway.min_satang <= order.total_satang <= gateway.max_satang:
            raise ApiError(409, msg.AMOUNT_NOT_ALLOWED(min_satang=gateway.min_satang, max_satang=gateway.max_satang))
        payment = services.new_attempt(order, method=PaymentMethod.TRUEMONEY)
    try:
        charge = gateway.create(key=f"payment-{payment.pk}", amount_satang=payment.amount_satang, description=order.number,
                                return_url=order_url(order), expires_at=payment.expires_at)
    except GatewayError:
        log.exception("TrueMoney could not start payment %s", payment.pk)
        cache.set(DOWN, True, 60)             # offer PromptPay only, for a minute
        Payment.objects.filter(pk=payment.pk).update(status=PaymentStatus.FAILED, failure=GatewayFailure.UNAVAILABLE, provider_final=True)
        raise ApiError(503, msg.GATEWAY_DOWN) from None
    payment.provider_ref, payment.pay_url = charge.id, charge.pay_url
    payment.save(update_fields=["provider_ref", "pay_url"])
    return payment


def sync(payment: Payment, *, now: bool = False) -> Payment:
    """Asks the service how this payment stands and acts on the answer. now: also if it was asked a moment ago."""
    if payment.provider_final or not payment.provider_ref or payment.is_test != gateways.is_sandbox():
        return payment
    asked = Payment.objects.filter(pk=payment.pk)
    if not now:
        asked = asked.filter(Q(provider_checked_at=None) | Q(provider_checked_at__lt=timezone.now() - ASK_AGAIN))
    if not asked.update(provider_checked_at=timezone.now()):
        return Payment.objects.get(pk=payment.pk)
    gateway = gateways.truemoney()
    try:
        if gateway is None:
            raise GatewayError("not connected")
        charge = gateway.fetch(payment.provider_ref)
    except GatewayError:
        log.warning("TrueMoney did not say how payment %s stands", payment.pk, exc_info=True)
        return payment
    return _apply(payment, charge)


@transaction.atomic
def _apply(payment: Payment, charge: Charge) -> Payment:
    if charge.status == ChargeStatus.PENDING:
        return payment
    if charge.status == ChargeStatus.SUCCESSFUL:
        # Also when the order was cancelled or paid in the meantime: the money is here, so it is recorded and owed back.
        payment = services.confirm(payment, actor=PaymentMethod.TRUEMONEY.value, received_satang=charge.amount_satang, by_gateway=True)
    else:
        _, payment = services.lock_both(payment)
        if payment.status in (PaymentStatus.PENDING, PaymentStatus.EXPIRED):
            failed = charge.status == ChargeStatus.FAILED
            payment.status = PaymentStatus.FAILED if failed else PaymentStatus.EXPIRED
            payment.failure = (charge.failure or GatewayFailure.OTHER) if failed else ""
    payment.provider_final, payment.fee_satang = True, charge.fee_satang
    payment.save()
    return payment


def open_charges():
    return Payment.objects.filter(provider_final=False, is_test=gateways.is_sandbox()).exclude(provider_ref="")


def sync_order(order: Order) -> None:
    """Before an order is cancelled or paid another way: has it been paid already?"""
    for p in open_charges().filter(order=order):
        sync(p, now=True)


def sync_due() -> int:
    """For webhooks that never came. New payments every time, older ones now and then."""
    at = timezone.now()
    due = open_charges().filter(created_at__gt=at - GIVE_UP).filter(
        Q(created_at__gt=at - timedelta(hours=2)) | Q(provider_checked_at=None) | Q(provider_checked_at__lt=at - timedelta(minutes=30)))
    return sum(sync(p).provider_final for p in due)


def receive_webhook(headers, raw: bytes) -> None:
    """Raises BadWebhook before anything is stored. The body is never believed: it only says which charge to ask about."""
    gateway = gateways.truemoney()
    if gateway is None:
        raise ApiError(404, msg.METHOD_NOT_OFFERED)
    event = gateway.read_webhook(headers, raw)
    try:
        with transaction.atomic():
            row = ProviderEvent.objects.create(event_id=event.id, charge_id=event.charge_id, body=raw.decode("utf-8", "replace")[:20_000], is_test=gateways.is_sandbox())
    except IntegrityError:
        return                                # sent twice: handled the first time
    payment = Payment.objects.filter(provider_ref=event.charge_id).first()
    if payment and sync(payment, now=True).provider_final:
        row.handled_at = timezone.now()
        row.save(update_fields=["handled_at"])
