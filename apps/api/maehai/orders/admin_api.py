"""Staff-only order management for the back office."""
from django.db.models import Q
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from ninja import Router
from ninja.errors import HttpError
from ninja.pagination import LimitOffsetPagination, paginate

from maehai.core.auth import requires
from maehai.core.i18n import tr
from maehai.core.models import audit
from maehai.core.permissions import check, has
from maehai.inventory import services as stock
from maehai.inventory.models import Branch
from maehai.payments import services as payment_services
from maehai.payments.models import Payment

from . import services
from .access import staff_orders
from .models import Order, OrderStatus
from .schemas import BranchIn, FeeIn, OrderOut, OrderSummaryOut, PaymentOut, RejectIn, StatusIn
from .serializers import order_out, payment_out

router = Router(tags=["admin-orders"])


def _qs(request):
    return staff_orders(request).select_related("shipping_method", "fulfillment_branch").prefetch_related("items", "events", "payments")


def _fresh(order: Order) -> Order:
    """The order just changed, as it is now. Not limited to the person's branches: they may have moved it to another one."""
    return Order.objects.select_related("shipping_method", "fulfillment_branch").prefetch_related("items", "events", "payments").get(pk=order.pk)


def _payment(request, payment_id: int) -> Payment:
    return get_object_or_404(Payment, pk=payment_id, order__in=staff_orders(request))


@router.get("/orders", response=list[OrderSummaryOut], auth=requires("orders.view"))
@paginate(LimitOffsetPagination)
def list_orders(request, status: str | None = None, q: str | None = None):
    qs = staff_orders(request).select_related("shipping_method")
    if status:
        qs = qs.filter(status=status)
    if q:
        qs = qs.filter(Q(number__icontains=q) | Q(customer_name__icontains=q) | Q(phone__icontains=q.replace("-", "")))
    return [{**order_out_summary(o)} for o in qs]


def order_out_summary(o: Order) -> dict:
    return {"number": o.number, "status": o.status, "status_label": tr(OrderStatus(o.status).label),
            "customer_name": o.customer_name, "phone": o.phone, "shipping_method": o.shipping_method,
            "requested_date": o.requested_date, "total_satang": o.total_satang, "created_at": o.created_at}


@router.get("/orders/{number}", response=OrderOut, auth=requires("orders.view"))
def get_order(request, number: str):
    return order_out(request, get_object_or_404(_qs(request), number=number), staff=True, can_see_slips=has(request.user, "payments.review"))


@router.post("/orders/{number}/fee", response=OrderOut, auth=requires("orders.quote"))
def set_fee(request, number: str, data: FeeIn):
    order = services.quote_fee(get_object_or_404(staff_orders(request), number=number), data.fee_satang, actor=request.user.get_username())
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, "payments.review"))


@router.post("/orders/{number}/status", response=OrderOut, auth=requires("orders.view"))
def set_status(request, number: str, data: StatusIn):
    order = get_object_or_404(staff_orders(request), number=number)
    if data.status == OrderStatus.CANCELLED:
        # Cancelling after payment means the shop owes money back, so it needs the stronger permission.
        paid = order.status in (OrderStatus.PAID, OrderStatus.PACKING)
        check(request, "orders.cancel_paid" if paid else "orders.cancel")
        if paid:
            audit(request, "order.cancel_paid", order.number, f"สถานะก่อนยกเลิก: {order.status}")
    else:
        check(request, "orders.fulfil")
    order = services.staff_set_status(order, data.status, actor=request.user.get_username(), tracking_ref=data.tracking_ref)
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, "payments.review"))


@router.post("/payments/{payment_id}/confirm", response=PaymentOut, auth=requires("payments.review"))
def confirm_payment(request, payment_id: int):
    p = payment_services.confirm(_payment(request, payment_id), actor=request.user.get_username())
    return payment_out(request, p, include_qr=False, staff=True)


@router.post("/payments/{payment_id}/reject", response=PaymentOut, auth=requires("payments.review"))
def reject_payment(request, payment_id: int, data: RejectIn):
    p = payment_services.reject(_payment(request, payment_id), actor=request.user.get_username(), reason=data.reason)
    return payment_out(request, p, include_qr=False, staff=True)


@router.post("/orders/{number}/branch", response=OrderOut, auth=requires("orders.fulfil"))
def set_branch(request, number: str, data: BranchIn):
    """Choose which branch's stock fills a delivery order. Pickup orders always use the branch the customer picked."""
    order = get_object_or_404(staff_orders(request), number=number)
    if order.shipping_method.branch_id:
        raise HttpError(409, "ออเดอร์รับที่ร้านเปลี่ยนสาขาไม่ได้")
    if order.status not in (OrderStatus.PENDING_QUOTE, OrderStatus.WAITING_PAYMENT, OrderStatus.PAID, OrderStatus.PACKING):
        raise HttpError(409, "คำสั่งซื้อนี้ปิดแล้ว")
    branch = get_object_or_404(Branch, code=data.branch, is_active=True)
    stock.reassign_branch(order, branch)
    services.log(order, "branch", f"จัดจากสาขา {branch.name}", actor=request.user.get_username())
    return order_out(request, _fresh(order), staff=True, can_see_slips=has(request.user, "payments.review"))


@router.get("/payments/{payment_id}/slip", auth=requires("payments.review"))
def download_slip(request, payment_id: int):
    """Payment slips are private. They are stored outside the public /media paths and only served here to logged-in staff."""
    p = _payment(request, payment_id)
    if not p.slip:
        raise Http404
    resp = FileResponse(p.slip.open("rb"))
    resp["Cache-Control"] = "private, no-store"
    resp["X-Content-Type-Options"] = "nosniff"
    return resp
