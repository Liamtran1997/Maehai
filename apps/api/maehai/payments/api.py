from django.shortcuts import get_object_or_404
from ninja import File, Form, Router
from ninja.files import UploadedFile

from maehai.core import ratelimit
from maehai.orders.access import order_by_token
from maehai.orders.schemas import PaymentOut
from maehai.orders.serializers import payment_out

from . import services

router = Router(tags=["payments"])


@router.post("/{number}/charge", response=PaymentOut)
def charge(request, number: str, token: str):
    """Get (or create) the PromptPay QR for this order."""
    order = order_by_token(request, number, token)
    if services.live_payment(order) is None:             # looking at the same QR again costs nothing
        ratelimit.hit("charge_order", order.number)
    return payment_out(request, services.start_payment(order), include_qr=True)


@router.post("/{number}/slip", response=PaymentOut)
def upload_slip(request, number: str, token: str, slip: File[UploadedFile], payment_id: Form[int | None] = None):
    """payment_id: the QR the customer paid. The one on their screen may have run out or been replaced since, and the money
    is where that QR pointed. Without it (an old page) the slip goes to the newest attempt."""
    order = order_by_token(request, number, token)
    ratelimit.hit("slip_order", order.number)
    ratelimit.hit("slip_ip", ratelimit.client_ip(request))
    payment = get_object_or_404(order.payments, pk=payment_id) if payment_id else services.main_payment(list(order.payments.all()))
    return payment_out(request, services.submit_slip(payment or services.start_payment(order), slip), include_qr=False)
