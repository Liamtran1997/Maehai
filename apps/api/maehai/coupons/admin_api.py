"""Staff-only coupon management."""
from datetime import datetime

from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Field, Router, Schema
from ninja.errors import HttpError

from maehai.core import messages as common
from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm, RunState
from maehai.core.models import audit
from maehai.core.periods import check_percent, check_period, run_state

from . import messages as msg
from .models import CODE_RE, Coupon, CouponRedemption

router = Router(tags=["admin-coupons"])


class CouponIn(Schema):
    code: str
    name: str = Field(min_length=1, max_length=100)
    kind: str                                   # percent | amount
    value: int = Field(gt=0)                    # percent, or satang off the order
    max_discount_satang: int | None = Field(default=None, gt=0)
    min_subtotal_satang: int = Field(default=0, ge=0)
    exclude_discounted_items: bool = False
    usage_limit: int | None = Field(default=None, gt=0)
    per_phone_limit: int | None = Field(default=1, gt=0)
    starts_at: datetime
    ends_at: datetime | None = None
    is_active: bool = True


class CouponOut(Schema):
    id: int
    code: str
    name: str
    kind: str
    value: int
    label: str
    max_discount_satang: int | None
    min_subtotal_satang: int
    exclude_discounted_items: bool
    usage_limit: int | None
    per_phone_limit: int | None
    starts_at: datetime
    ends_at: datetime | None
    is_active: bool
    used_count: int
    remaining: int | None
    discount_given_satang: int
    state: str                                  # scheduled | running | ended | off | exhausted


class RedemptionOut(Schema):
    order_number: str
    customer_name: str
    phone: str
    discount_satang: int
    created_at: datetime
    released: bool


def _out(c: Coupon, stats: dict | None = None) -> dict:
    s = stats if stats is not None else CouponRedemption.objects.filter(coupon=c, released_at__isnull=True).aggregate(n=Count("id"), d=Sum("discount_satang"))
    used, given = s["n"] or 0, s["d"] or 0
    state = run_state(is_active=c.is_active, starts_at=c.starts_at, ends_at=c.ends_at, now=timezone.now())
    if state == RunState.RUNNING and c.usage_limit is not None and used >= c.usage_limit:
        state = RunState.EXHAUSTED
    return {"id": c.id, "code": c.code, "name": c.name, "kind": c.kind, "value": c.value, "label": c.customer_label,
            "max_discount_satang": c.max_discount_satang, "min_subtotal_satang": c.min_subtotal_satang,
            "exclude_discounted_items": c.exclude_discounted_items, "usage_limit": c.usage_limit,
            "per_phone_limit": c.per_phone_limit, "starts_at": c.starts_at, "ends_at": c.ends_at, "is_active": c.is_active,
            "used_count": used, "remaining": None if c.usage_limit is None else max(0, c.usage_limit - used),
            "discount_given_satang": given, "state": state}


def _validate(data: CouponIn) -> str:
    code = data.code.strip().upper()
    if not CODE_RE.match(code):
        raise HttpError(422, msg.BAD_CODE)
    if data.kind not in Coupon.Kind.values:
        raise HttpError(422, common.BAD_DISCOUNT_KIND)
    if data.kind == Coupon.Kind.PERCENT:
        check_percent(data.value)
    if data.kind == Coupon.Kind.AMOUNT and data.max_discount_satang is not None:
        raise HttpError(422, msg.CAP_ONLY_FOR_PERCENT)
    if data.kind == Coupon.Kind.FREE_SHIPPING and data.max_discount_satang is not None:
        raise HttpError(422, msg.FREE_SHIPPING_HAS_NO_CAP)
    check_period(data.starts_at, data.ends_at)
    return code


@router.get("/coupons", response=list[CouponOut], auth=requires(Perm.COUPONS_VIEW))
def list_coupons(request):
    stats = {r["coupon_id"]: r for r in CouponRedemption.objects.filter(released_at__isnull=True)
             .values("coupon_id").annotate(n=Count("id"), d=Sum("discount_satang")).order_by("coupon_id")}
    return [_out(c, stats.get(c.id, {"n": 0, "d": 0})) for c in Coupon.objects.order_by("-created_at", "-id")]


@router.post("/coupons", response={201: CouponOut}, auth=requires(Perm.PRICING_MANAGE))
def create_coupon(request, data: CouponIn):
    code = _validate(data)
    if Coupon.objects.filter(code=code).exists():
        raise HttpError(409, msg.CODE_TAKEN)
    fields = data.dict(exclude={"code"})
    c = Coupon.objects.create(code=code, created_by=actor_of(request), **fields)
    audit(request, Audit.COUPON_CREATE, c.code, c.label)
    return 201, _out(c)


@router.put("/coupons/{coupon_id}", response=CouponOut, auth=requires(Perm.PRICING_MANAGE))
def update_coupon(request, coupon_id: int, data: CouponIn):
    c = get_object_or_404(Coupon, pk=coupon_id)
    code = _validate(data)
    if code != c.code:
        if c.redemptions.exists():
            raise HttpError(409, msg.USED_CODE_CANNOT_CHANGE)
        if Coupon.objects.filter(code=code).exists():
            raise HttpError(409, msg.CODE_TAKEN)
    for k, v in data.dict(exclude={"code"}).items():
        setattr(c, k, v)
    c.code = code
    c.save()
    audit(request, Audit.COUPON_UPDATE, c.code, c.label)
    return _out(c)


@router.post("/coupons/{coupon_id}/end", response=CouponOut, auth=requires(Perm.PRICING_MANAGE))
def end_coupon(request, coupon_id: int):
    """Stop the code now. Orders that already used it keep their discount."""
    c = get_object_or_404(Coupon, pk=coupon_id)
    now = timezone.now()
    if c.starts_at > now:
        c.is_active = False
    elif not c.ends_at or c.ends_at > now:
        c.ends_at = now
    c.save()
    audit(request, Audit.COUPON_END, c.code)
    return _out(c)


@router.delete("/coupons/{coupon_id}", response={204: None}, auth=requires(Perm.PRICING_MANAGE))
def delete_coupon(request, coupon_id: int):
    c = get_object_or_404(Coupon, pk=coupon_id)
    if c.redemptions.exists():
        raise HttpError(409, msg.USED_CODE_CANNOT_GO)
    audit(request, Audit.COUPON_DELETE, c.code)
    c.delete()
    return 204, None


@router.get("/coupons/{coupon_id}/redemptions", response=list[RedemptionOut], auth=requires(Perm.COUPONS_VIEW))
def redemptions(request, coupon_id: int):
    get_object_or_404(Coupon, pk=coupon_id)
    rows = CouponRedemption.objects.filter(coupon_id=coupon_id).select_related("order").order_by("-id")[:200]
    return [{"order_number": r.order.number, "customer_name": r.order.customer_name, "phone": r.phone,
             "discount_satang": r.discount_satang, "created_at": r.created_at, "released": r.released_at is not None} for r in rows]

