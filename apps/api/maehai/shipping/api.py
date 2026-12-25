from collections import Counter

from django.conf import settings
from django.http import HttpResponse
from ninja import Router, Schema

from maehai.catalog.models import ProductVariant
from maehai.core import messages as common
from maehai.core.errors import ApiError
from maehai.core.i18n import localized
from maehai.inventory.services import shortages_by_method
from maehai.orders.schemas import ItemIn
from maehai.orders.services import MAX_LINES, MAX_QTY_PER_LINE

from . import areas
from .models import ShippingMethod
from .schedule import closed_dates, earliest_fulfillment_date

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
    closed_dates: list[str]       # later days without delivery, besides Sundays
    cutoff_hour: int


@router.get("/methods", response=list[ShippingMethodOut])
def list_methods(request):
    return [{"code": m.code, "name": localized(m, "name"), "kind": m.kind, "description": localized(m, "description"),
             "requires_address": m.requires_address, "fee_is_quoted": m.fee_is_quoted}
            for m in ShippingMethod.objects.filter(is_active=True)]


class StockIn(Schema):
    items: list[ItemIn]


class ShortItemOut(Schema):
    sku: str
    left: int


class MethodStockOut(Schema):
    code: str
    short: list[ShortItemOut]     # empty = the whole cart is there


@router.post("/stock", response=list[MethodStockOut])
def method_stock(request, data: StockIn):
    """Which ways of receiving the goods can fill this cart now, so the customer knows before ordering."""
    if not data.items or len(data.items) > MAX_LINES:
        raise ApiError(422, common.BAD_CART)
    qty = Counter()
    for i in data.items:
        if not 1 <= i.quantity <= MAX_QTY_PER_LINE:
            raise ApiError(422, common.ITEM_QUANTITY_RANGE(max=MAX_QTY_PER_LINE))
        qty[i.sku] += i.quantity
    lines = [(v, qty[v.sku]) for v in ProductVariant.objects.filter(sku__in=qty)]
    short = shortages_by_method(lines, ShippingMethod.objects.filter(is_active=True))
    return [{"code": code, "short": items} for code, items in short.items()]


class ProvinceOut(Schema):
    code: int
    name: str                 # Thai: what an order stores
    name_en: str


class PostalCodeOut(Schema):
    code: str
    where: str                # which part of the subdistrict, when it has several codes
    where_en: str


class SubdistrictOut(Schema):
    name: str
    name_en: str
    postal_codes: list[PostalCodeOut]


class DistrictOut(Schema):
    name: str
    name_en: str
    subdistricts: list[SubdistrictOut]


def _keep_for_a_day(response) -> None:
    response["Cache-Control"] = "public, max-age=86400"


@router.get("/areas", response=list[ProvinceOut])
def list_provinces(request, response: HttpResponse):
    """For choosing an address instead of typing it."""
    _keep_for_a_day(response)
    return areas.provinces()


@router.get("/areas/{province_code}", response=list[DistrictOut])
def list_districts(request, response: HttpResponse, province_code: int):
    """Everything inside one province, so the phone never loads the whole country."""
    found = areas.districts(province_code)
    if found is None:
        raise ApiError(404, common.NOT_FOUND)
    _keep_for_a_day(response)
    return found


@router.get("/schedule", response=ScheduleOut)
def schedule(request):
    first = earliest_fulfillment_date()
    return {"earliest_date": first.isoformat(), "closed_dates": [d.isoformat() for d in closed_dates(first)], "cutoff_hour": settings.ORDER_CUTOFF_HOUR}
