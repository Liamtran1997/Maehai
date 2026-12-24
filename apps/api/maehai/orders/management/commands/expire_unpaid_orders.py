from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db.models import Exists, OuterRef
from django.utils import timezone

from maehai.orders import services
from maehai.orders.models import Order, OrderEvent, OrderEventKind, OrderStatus
from maehai.payments.models import PaymentStatus

# The customer can only pay (again) from these moments on, so the time to pay starts over.
RESTARTS_THE_CLOCK = (OrderEventKind.FEE_QUOTED, OrderEventKind.PAYMENT_REJECTED)


class Command(BaseCommand):
    help = ("Cancel orders still unpaid after ORDER_UNPAID_EXPIRY_MINUTES so their reserved stock goes back on sale. "
            "The time runs from the order, the last shipping quote or the last refused slip, whichever is latest. "
            "Orders that staff placed for a customer get STAFF_ORDER_EXPIRY_HOURS instead. "
            "Orders with a slip waiting for review, and orders still waiting for the shop to quote shipping, are never touched. Run every 5 minutes.")

    def add_arguments(self, parser):
        parser.add_argument("--minutes", type=int, default=settings.ORDER_UNPAID_EXPIRY_MINUTES)

    def handle(self, *args, minutes, **opts):
        n = self._expire(Order.objects.filter(created_by=""), minutes, f"{minutes} นาที")
        hours = settings.STAFF_ORDER_EXPIRY_HOURS
        n += self._expire(Order.objects.exclude(created_by=""), hours * 60, f"{hours} ชั่วโมง")
        self.stdout.write(f"Cancelled {n} unpaid order(s).")

    def _expire(self, orders, minutes: int, limit: str) -> int:
        cutoff = timezone.now() - timedelta(minutes=minutes)
        restarted = OrderEvent.objects.filter(order=OuterRef("pk"), kind__in=RESTARTS_THE_CLOCK, created_at__gte=cutoff)
        stale = list(orders.filter(status=OrderStatus.WAITING_PAYMENT, created_at__lt=cutoff)
                     .exclude(payments__status=PaymentStatus.SLIP_SUBMITTED).exclude(Exists(restarted)))
        for o in stale:
            services.staff_set_status(o, OrderStatus.CANCELLED, actor="system", tracking_ref=f"หมดเวลาชำระเงิน {limit}")
        return len(stale)
