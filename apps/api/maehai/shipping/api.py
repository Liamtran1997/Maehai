from django.conf import settings
from ninja import Router, Schema

from maehai.core.i18n import localized

from .models import ShippingMethod
from .schedule import earliest_fulfillment_date

router = Router(tags=["shipping"])


class ShippingMethodOut(Schema):
    code: str
    name: str
    kind: str
    description: str
    requires_address: bool
    fee_is_quoted: bool


class ScheduleOut(Schema):
    earliest_date: str
    cutoff_hour: int


@router.get("/methods", response=list[ShippingMethodOut])
def list_methods(request):
    return [{"code": m.code, "name": localized(m, "name"), "kind": m.kind, "description": localized(m, "description"),
             "requires_address": m.requires_address, "fee_is_quoted": m.fee_is_quoted}
            for m in ShippingMethod.objects.filter(is_active=True)]


@router.get("/schedule", response=ScheduleOut)
def schedule(request):
    return {"earliest_date": earliest_fulfillment_date().isoformat(), "cutoff_hour": settings.ORDER_CUTOFF_HOUR}
