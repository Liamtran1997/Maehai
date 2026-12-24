from django.shortcuts import get_object_or_404
from ninja import File, Form, Router, Schema
from ninja.files import UploadedFile

from maehai.core import ratelimit
from maehai.core.errors import ApiError
from maehai.orders.access import order_by_token
from maehai.orders.schemas import PaymentOut
from maehai.orders.serializers import payment_out

from . import gateways, online, services
from . import messages as msg
from .gateways.base import BadWebhook
from .models import PaymentMethod, PaymentStatus

router = Router(tags=["payments"])


class ModeOut(Schema):
    test_mode: bool


@router.get("/mode", response=ModeOut)
def mode(request):
    """Every page says so when no real money moves."""
    return {"test_mode": gateways.is_sandbox()}


@router.post("/webhooks/truemoney", response={200: dict})
def truemoney_webhook(request):
    """Called by the payment service. No rate limit, which could lock out the service itself: a wrong signature stops it before anything is stored."""
    try:
        online.receive_webhook(request.headers, request.body)
    except BadWebhook:
        raise ApiError(400, msg.BAD_WEBHOOK) from None
    return {"ok": True}


@router.post("/{number}/charge", response=PaymentOut)
def charge(request, number: str, token: str, method: PaymentMethod = PaymentMethod.PROMPTPAY):
    """Get (or start) the way to pay this order: a PromptPay QR, or the page of TrueMoney. Choosing another way closes the first,
    but not before asking whether it was already paid."""
    order = order_by_token(request, number, token)
    current = services.live_payment(order)
    if current is None or (current.status == PaymentStatus.PENDING and current.method != method):       # looking again costs nothing
        ratelimit.hit("charge_order", order.number)
        online.sync_order(order)
    payment = online.start(order) if method == PaymentMethod.TRUEMONEY else services.start_payment(order)
    return payment_out(request, payment, include_qr=True)


@router.post("/{number}/check", response=PaymentOut | None)
def check(request, number: str, token: str):
    """The customer is back from TrueMoney, or waiting: ask how it stands. Asked at most every few seconds, however often this is called."""
    order = order_by_token(request, number, token)
    for p in online.open_charges().filter(order=order):
        online.sync(p)
    return payment_out(request, services.main_payment(list(order.payments.select_related("receiving_account"))), include_qr=True)


@router.post("/{number}/slip", response=PaymentOut)
def upload_slip(request, number: str, token: str, slip: File[UploadedFile], payment_id: Form[int | None] = None):
    """payment_id: the QR the customer paid. The one on their screen may have run out or been replaced since, and the money
    is where that QR pointed. Without it (an old page) the slip goes to the newest attempt."""
    order = order_by_token(request, number, token)
    ratelimit.hit("slip_order", order.number)
    ratelimit.hit("slip_ip", ratelimit.client_ip(request))
    payment = get_object_or_404(order.payments, pk=payment_id) if payment_id else services.main_payment(list(order.payments.filter(method=PaymentMethod.PROMPTPAY)))
    return payment_out(request, services.submit_slip(payment or services.start_payment(order), slip), include_qr=False)
