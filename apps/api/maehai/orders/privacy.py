"""Forgetting customers. docs/specs/operations.md, part 3.

What was sold, for how much and when stays, for the books and the reports. Who bought it goes: name, phone, address, LINE,
notes, the slip pictures and the messages that were sent. It cannot be undone, except from a backup.
"""
import logging
from datetime import datetime

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from maehai.coupons.models import CouponRedemption
from maehai.inventory.models import RestockRequest
from maehai.notifications.models import Outbox
from maehai.payments.models import Payment, PaymentSlip, PaymentStatus, Refund
from maehai.payments.services import awaiting_refund

from .models import Order, OrderEvent, OrderStatus, new_token

log = logging.getLogger(__name__)
OVER = (OrderStatus.SHIPPED, OrderStatus.DONE, OrderStatus.CANCELLED)


def _years_ago(years: int, now: datetime) -> datetime:
    try:
        return now.replace(year=now.year - years)
    except ValueError:                                       # 29 February
        return now.replace(year=now.year - years, day=28)


def _finished():
    """Orders nothing more will happen to. Money that is still owed back needs a name to send it to."""
    return Order.objects.filter(status__in=OVER, forgotten_at=None).exclude(pk__in=awaiting_refund().values("order_id")) \
        .exclude(pk__in=Payment.objects.filter(status=PaymentStatus.SLIP_SUBMITTED).values("order_id"))


def due(now: datetime | None = None):
    """Orders older than the owner decided to keep them. Nothing while that has not been decided."""
    if settings.CUSTOMER_DATA_KEEP_YEARS < 1:
        return Order.objects.none()
    return _finished().filter(created_at__lt=_years_ago(settings.CUSTOMER_DATA_KEEP_YEARS, timezone.localtime(now)))


def of_customer(phone: str):
    """A customer asked for it: their finished orders, however recent."""
    return _finished().filter(phone=phone)


def forget(order: Order) -> None:
    # Files first. If this stops halfway the order is still on the list, and the next run starts it again.
    slips = PaymentSlip.objects.filter(payment__order=order)
    for slip in slips.exclude(image=""):
        slip.image.storage.delete(slip.image.name)
    with transaction.atomic():
        slips.update(image="")
        Refund.objects.filter(payment__order=order).update(note="")
        Payment.objects.filter(order=order).update(reject_reason="")
        OrderEvent.objects.filter(order=order).update(detail="")
        CouponRedemption.objects.filter(order=order).update(phone="")
        Outbox.objects.filter(order=order).delete()
        # A new token: the link the customer has does not open the order any more.
        Order.objects.filter(pk=order.pk).update(
            customer_name="", phone="", line_user_id="", address_line="", subdistrict="", district="", province="", postal_code="",
            note="", visitor_ref="", public_token=new_token(), forgotten_at=timezone.now())


def forget_all(orders) -> int:
    done = 0
    for order in orders.order_by("id").iterator(chunk_size=200):
        forget(order)
        done += 1
    if done:
        log.info("forgot the customers of %s orders", done)
    return done


def forget_old_restock_requests(now: datetime | None = None) -> int:
    if settings.CUSTOMER_DATA_KEEP_YEARS < 1:
        return 0
    return RestockRequest.objects.filter(created_at__lt=_years_ago(settings.CUSTOMER_DATA_KEEP_YEARS, timezone.localtime(now))).delete()[0]
