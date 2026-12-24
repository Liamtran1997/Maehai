"""When can an order be fulfilled? Cut-off at 13:00, no Sundays, no days the shop has marked as closed."""
from datetime import date, datetime, timedelta

from django.conf import settings
from django.utils import timezone

from maehai.core.errors import Message

from . import messages as msg
from .models import ClosedDay


def closed_dates(first: date) -> list[date]:
    """Days from `first` on that the shop has marked as closed. Sundays are not among them."""
    return list(ClosedDay.objects.filter(day__gte=first).values_list("day", flat=True))


def _next_open(d: date) -> date:
    closed = set(closed_dates(d))
    while d.weekday() in settings.NO_FULFILLMENT_WEEKDAYS or d in closed:
        d += timedelta(days=1)
    return d


def is_closed(d: date) -> bool:
    return _next_open(d) != d


def earliest_fulfillment_date(now: datetime | None = None) -> date:
    now = timezone.localtime(now or timezone.now())
    return _next_open(now.date() + timedelta(days=1 if now.hour < settings.ORDER_CUTOFF_HOUR else 2))


def validate_fulfillment_date(d: date, now: datetime | None = None) -> Message | None:
    """Returns what is wrong with the date, or None if the date is acceptable."""
    if d < earliest_fulfillment_date(now):
        return msg.DATE_TOO_SOON
    if is_closed(d):
        return msg.SHOP_CLOSED_THAT_DAY
    return None
