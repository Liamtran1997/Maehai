"""Staff-only order management for the back office."""
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from ninja import Router
from ninja.pagination import LimitOffsetPagination, paginate

from maehai.catalog.models import Product
from maehai.catalog.pricing import prices_for
from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm
from maehai.core.errors import ApiError
from maehai.core.models import audit
from maehai.core.permissions import check, has
from maehai.inventory import services as stock
from maehai.inventory.models import Branch
from maehai.payments import online
from maehai.payments import services as payment_services
from maehai.payments.models import Payment, PaymentSlip, PaymentStatus
from maehai.shipping.schedule import closed_dates, earliest_fulfillment_date

from . import messages as msg
from . import services
from .access import staff_methods, staff_orders
from .models import (
    PAID_STILL_HERE_STATUSES,
    STILL_HERE_STATUSES,
    Order,
    OrderEventKind,
    OrderStatus,
)
from .schemas import (
    BranchIn,
    ConfirmIn,
    DateIn,
    FeeIn,
    OrderOptionsOut,
    OrderOut,
    OrderSummaryOut,
    PaymentOut,
    RefundIn,
    RejectIn,
    StaffOrderIn,
    StatusIn,
)
from .serializers import order_out, payment_out

router = Router(tags=["admin-orders"])


def _qs(request):
    return staff_orders(request).select_related("shipping_method", "fulfillment_branch").prefetch_related("items__variant__product", "events", "payments__refunds", "payments__slips", "payments__receiving_account")


def _fresh(order: Order) -> Order:
    """The order just changed, as it is now. Not limited to the person's branches: they may have moved it to another one."""
    return Order.objects.select_related("shipping_method", "fulfillment_branch").prefetch_related("items__variant__product", "events", "payments__refunds", "payments__slips", "payments__receiving_account").get(pk=order.pk)


def _payment(request, payment_id: int) -> Payment:
    return get_object_or_404(Payment, pk=payment_id, order__in=staff_orders(request))


@router.get("/orders", response=list[OrderSummaryOut], auth=requires(Perm.ORDERS_VIEW))
@paginate(LimitOffsetPagination)
def list_orders(request, status: str | None = None, q: str | None = None, channel: str | None = None, refund_due: bool = False,
                slip: bool | None = None):
    """slip: true = only orders with a slip to check, false = only the others."""
    qs = staff_orders(request).select_related("shipping_method") \
        .annotate(slip_to_check=payment_services.with_waiting_slip())
    if slip is not None:
        qs = qs.filter(slip_to_check=slip)
    if status:
        qs = qs.filter(status=status)
    if channel:
        qs = qs.filter(channel=channel)
    if refund_due:
        qs = qs.filter(pk__in=payment_services.awaiting_refund().values("order_id"))
    if q:
        qs = qs.filter(Q(number__icontains=q) | Q(customer_name__icontains=q) | Q(phone__icontains=q.replace("-", "")))
    return [{**order_out_summary(o)} for o in qs]


def order_out_summary(o: Order) -> dict:
    return {"number": o.number, "status": o.status,
            "customer_name": o.customer_name, "phone": o.phone, "shipping_method": o.shipping_method,
            "requested_date": o.requested_date, "total_satang": o.total_satang, "created_at": o.created_at,
            "channel": o.channel, "slip_to_check": o.slip_to_check}


@router.get("/order-options", response=OrderOptionsOut, auth=requires(Perm.ORDERS_CREATE))
def order_options(request):
    """What the "order for a customer" form offers: today's prices and what is left, as in the shop."""
    products = list(Product.objects.visible().prefetch_related("variants"))
    first = earliest_fulfillment_date()
    sizes = {p.pk: [v for v in p.variants.all() if v.is_active] for p in products}
    flat = [v for vs in sizes.values() for v in vs]
    prices, left = prices_for(flat), stock.available_map(v.id for v in flat)
    return {
        "earliest_date": first,
        "closed_dates": closed_dates(first),
        "methods": [{"code": m.code, "name": m.name, "kind": m.kind, "requires_address": m.requires_address} for m in staff_methods(request)],
        "products": [{"name": p.name, "variants": [{"sku": v.sku, "label": v.label, "price_satang": prices[v.id].satang, "available": left.get(v.id)}
                                                   for v in sizes[p.pk]]} for p in products if sizes[p.pk]],
    }


@router.post("/orders", response={201: OrderOut}, auth=requires(Perm.ORDERS_CREATE))
def create_order(request, data: StaffOrderIn):
    """Place an order for a customer who wrote on LINE or called. They get the link, agree to the terms there and pay."""
    if not staff_methods(request).filter(code=data.shipping_method).exists():
        raise ApiError(403, msg.ORDER_NOT_YOUR_BRANCH)
    with transaction.atomic():
        order = services.create_order(
            items=[(i.sku, i.quantity) for i in data.items], customer_name=data.customer_name, phone=data.phone,
            shipping_code=data.shipping_method, requested_date=data.requested_date, address=data.address.dict(), note=data.note,
            coupon_code=data.coupon_code, channel=data.channel, created_by=actor_of(request))
        if not staff_orders(request).filter(pk=order.pk).exists():      # another branch had to fill it: they could not even open it
            raise ApiError(409, msg.YOUR_BRANCH_IS_SHORT)
    return 201, order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, Perm.PAYMENTS_REVIEW))


@router.post("/orders/{number}/refund", response=OrderOut, auth=requires(Perm.ORDERS_CANCEL_PAID))
def record_refund(request, number: str, data: RefundIn):
    """Write down that the customer got their money back. Nothing is transferred from here."""
    order = get_object_or_404(staff_orders(request), number=number)
    refund = payment_services.record_refund(order, amount_satang=data.amount_satang, paid_on=data.paid_on, method=data.method,
                                            reference=data.reference, note=data.note, actor=actor_of(request),
                                            payment_id=data.payment_id)
    audit(request, Audit.ORDER_REFUND, order.number, refund.note, amount_satang=refund.amount_satang, method=refund.method,
          reference=refund.reference)
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, Perm.PAYMENTS_REVIEW))


@router.get("/orders/{number}", response=OrderOut, auth=requires(Perm.ORDERS_VIEW))
def get_order(request, number: str):
    return order_out(request, get_object_or_404(_qs(request), number=number), staff=True, can_see_slips=has(request.user, Perm.PAYMENTS_REVIEW))


@router.post("/orders/{number}/fee", response=OrderOut, auth=requires(Perm.ORDERS_QUOTE))
def set_fee(request, number: str, data: FeeIn):
    order = services.quote_fee(get_object_or_404(staff_orders(request), number=number), data.fee_satang, actor=actor_of(request))
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, Perm.PAYMENTS_REVIEW))


@router.post("/orders/{number}/status", response=OrderOut, auth=requires(Perm.ORDERS_VIEW))
def set_status(request, number: str, data: StatusIn):
    order = get_object_or_404(staff_orders(request), number=number)
    if data.status == OrderStatus.CANCELLED:
        online.sync_order(order)                     # it may have been paid with TrueMoney just now
        order.refresh_from_db()
        # Cancelling after payment means the shop owes money back, so it needs the stronger permission.
        paid = order.status in PAID_STILL_HERE_STATUSES or order.payments.filter(status=PaymentStatus.SHORT).exists()
        check(request, Perm.ORDERS_CANCEL_PAID if paid else Perm.ORDERS_CANCEL)
        if paid:
            audit(request, Audit.ORDER_CANCEL_PAID, order.number, status=order.status)
    else:
        check(request, Perm.ORDERS_FULFIL)
    order = services.staff_set_status(order, data.status, actor=actor_of(request), tracking_ref=data.tracking_ref)
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, Perm.PAYMENTS_REVIEW))


@router.post("/payments/{payment_id}/confirm", response=PaymentOut, auth=requires(Perm.PAYMENTS_REVIEW))
def confirm_payment(request, payment_id: int, data: ConfirmIn):
    before = _payment(request, payment_id).status
    p = payment_services.confirm(_payment(request, payment_id), actor=actor_of(request), received_satang=data.received_satang,
                                 transaction_ref=data.transaction_ref, blocked_ok=has(request.user, Perm.PAYMENTS_ACCOUNTS))
    if p.status != before:
        audit(request, Audit.PAYMENT_CONFIRM, p.order.number, amount_satang=p.received_satang, account=str(p.receiving_account or ""),
              status=p.status, reference=data.transaction_ref)
    return payment_out(request, p, include_qr=False, staff=True)


@router.post("/payments/{payment_id}/check", response=PaymentOut, auth=requires(Perm.PAYMENTS_REVIEW))
def check_payment(request, payment_id: int):
    """TrueMoney: ask the payment service now."""
    return payment_out(request, online.sync(_payment(request, payment_id), now=True), include_qr=False, staff=True)


@router.post("/payments/{payment_id}/reject", response=PaymentOut, auth=requires(Perm.PAYMENTS_REVIEW))
def reject_payment(request, payment_id: int, data: RejectIn):
    p = payment_services.reject(_payment(request, payment_id), actor=actor_of(request), reason=data.reason)
    audit(request, Audit.PAYMENT_REJECT, p.order.number, data.reason, account=str(p.receiving_account or ""))
    return payment_out(request, p, include_qr=False, staff=True)


@router.post("/orders/{number}/branch", response=OrderOut, auth=requires(Perm.ORDERS_FULFIL))
def set_branch(request, number: str, data: BranchIn):
    """Choose which branch's stock fills a delivery order. Pickup orders always use the branch the customer picked."""
    order = get_object_or_404(staff_orders(request), number=number)
    if order.shipping_method.branch_id:
        raise ApiError(409, msg.PICKUP_KEEPS_BRANCH)
    if order.status not in STILL_HERE_STATUSES:
        raise ApiError(409, msg.ORDER_CLOSED)
    branch = get_object_or_404(Branch, code=data.branch, is_active=True)
    stock.reassign_branch(order, branch)
    services.log(order, OrderEventKind.BRANCH, actor=actor_of(request), branch=branch.code, name=branch.name)
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, Perm.PAYMENTS_REVIEW))


@router.post("/orders/{number}/date", response=OrderOut, auth=requires(Perm.ORDERS_FULFIL))
def set_date(request, number: str, data: DateIn):
    order = services.change_date(get_object_or_404(staff_orders(request), number=number), data.requested_date, actor=actor_of(request))
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, Perm.PAYMENTS_REVIEW))


@router.get("/payments/{payment_id}/slip", auth=requires(Perm.PAYMENTS_REVIEW))
def download_slip(request, payment_id: int):
    """Payment slips are private. They are stored outside the public /media paths and only served here to logged-in staff."""
    slip = _payment(request, payment_id).last_slip
    if slip is None:
        raise Http404
    return _picture(slip)


@router.get("/payment-slips/{slip_id}", auth=requires(Perm.PAYMENTS_REVIEW))
def download_earlier_slip(request, slip_id: int):
    slip = get_object_or_404(PaymentSlip.objects.exclude(image=""), pk=slip_id, payment__order__in=staff_orders(request))
    return _picture(slip)


def _picture(slip: PaymentSlip) -> FileResponse:
    resp = FileResponse(slip.image.open("rb"))
    resp["Cache-Control"] = "private, no-store"
    resp["X-Content-Type-Options"] = "nosniff"
    return resp
