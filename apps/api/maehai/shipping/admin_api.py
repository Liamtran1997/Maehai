"""Days the shop does not hand over goods: public holidays, New Year, a day off."""
from datetime import date, timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Router, Schema
from pydantic import Field

from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm
from maehai.core.errors import ApiError
from maehai.core.models import audit
from maehai.orders.models import Order, OrderStatus

from . import messages as msg
from .models import ClosedDay

router = Router(tags=["admin-shipping"])
MAX_DAYS_AT_ONCE = 31
HANDED_OVER = (OrderStatus.SHIPPED, OrderStatus.DONE, OrderStatus.CANCELLED)


class ClosedDayOut(Schema):
    day: date
    note: str
    orders: list[str]      # already promised for that day: somebody has to talk to these customers


class ClosedDaysIn(Schema):
    first: date
    last: date
    note: str = Field(default="", max_length=100)


def _upcoming() -> list[dict]:
    today = timezone.localdate()
    promised: dict[date, list[str]] = {}
    for number, day in Order.objects.filter(requested_date__gte=today).exclude(status__in=HANDED_OVER).order_by("id").values_list("number", "requested_date"):
        promised.setdefault(day, []).append(number)
    return [{"day": c.day, "note": c.note, "orders": promised.get(c.day, [])} for c in ClosedDay.objects.filter(day__gte=today)]


@router.get("/closed-days", response=list[ClosedDayOut], auth=requires(Perm.CLOSED_DAYS))
def list_closed_days(request):
    """From today on."""
    return _upcoming()


@router.post("/closed-days", response=list[ClosedDayOut], auth=requires(Perm.CLOSED_DAYS))
@transaction.atomic
def close_days(request, data: ClosedDaysIn):
    """Close every day from first to last. A day that was closed already gets the new note."""
    if data.last < data.first:
        raise ApiError(422, msg.CLOSED_DAYS_REVERSED)
    if data.first < timezone.localdate():
        raise ApiError(422, msg.CLOSED_DAYS_PAST)
    if (data.last - data.first).days >= MAX_DAYS_AT_ONCE:
        raise ApiError(422, msg.CLOSED_DAYS_TOO_MANY(days=MAX_DAYS_AT_ONCE))
    note = data.note.strip()
    for i in range((data.last - data.first).days + 1):
        ClosedDay.objects.update_or_create(day=data.first + timedelta(days=i), defaults={"note": note, "created_by": actor_of(request)})
    audit(request, Audit.SHOP_CLOSE_DAYS, detail=note, first=data.first.isoformat(), last=data.last.isoformat())
    return _upcoming()


@router.delete("/closed-days/{day}", response=list[ClosedDayOut], auth=requires(Perm.CLOSED_DAYS))
def open_day(request, day: date):
    closed = get_object_or_404(ClosedDay, day=day, day__gte=timezone.localdate())
    closed.delete()
    audit(request, Audit.SHOP_OPEN_DAY, detail=closed.note, first=day.isoformat(), last=day.isoformat())
    return _upcoming()
