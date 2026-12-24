from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db.models import Exists, OuterRef
from django.utils import timezone

from maehai.core.errors import ApiError
from maehai.orders import services
from maehai.orders.models import Order, OrderEvent, OrderStatus
from maehai.orders.services import RESTARTS_THE_CLOCK
from maehai.payments import online
from maehai.payments.models import PaymentStatus


class Command(BaseCommand):
    help = ("Cancel orders still unpaid after ORDER_UNPAID_EXPIRY_MINUTES so their reserved stock goes back on sale. "
            "The time runs from the order, the last shipping quote or the last refused slip, whichever is latest. "
            "Orders that staff placed for a customer get STAFF_ORDER_EXPIRY_HOURS instead. "
            "Orders with a slip waiting for review, and orders still waiting for the shop to quote shipping, are never touched. Run every 5 minutes.")

    def add_arguments(self, parser):
        parser.add_argument("--minutes", type=int, default=settings.ORDER_UNPAID_EXPIRY_MINUTES)

    def handle(self, *args, minutes, **opts):
        n = self._expire(Order.objects.filter(created_by=""), minutes)
        hours = settings.STAFF_ORDER_EXPIRY_HOURS
        n += self._expire(Order.objects.exclude(created_by=""), hours * 60)
        self.stdout.write(f"Cancelled {n} unpaid order(s).")

    def _expire(self, orders, minutes: int) -> int:
        cutoff = timezone.now() - timedelta(minutes=minutes)
        restarted = OrderEvent.objects.filter(order=OuterRef("pk"), kind__in=RESTARTS_THE_CLOCK, created_at__gte=cutoff)
        stale = list(orders.filter(status=OrderStatus.WAITING_PAYMENT, created_at__lt=cutoff)
                     .exclude(payments__status=PaymentStatus.SLIP_SUBMITTED).exclude(Exists(restarted)))
        cancelled = 0
        for o in stale:
            online.sync_order(o)          # paid with TrueMoney a moment ago, and the message is still on its way?
            try:
                services.staff_set_status(o, OrderStatus.CANCELLED, actor="system", only_unpaid=True, reason="unpaid", minutes=minutes)
                cancelled += 1
            except ApiError:
                pass          # paid, or a slip arrived, since the list was made: leave it, and go on with the others
        return cancelled
