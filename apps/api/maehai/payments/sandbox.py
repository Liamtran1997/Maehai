"""Pretend banks for PAYMENTS_MODE=sandbox. The QR leads to a page here instead of a PromptPay number, so real money cannot be
sent by mistake. Off (404) in live mode."""
import io
import secrets
from functools import wraps
from html import escape

from django.conf import settings
from django.core import signing
from django.core.files.uploadedfile import SimpleUploadedFile
from django.http import Http404, HttpResponse, HttpResponseRedirect
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.urls import path
from django.utils import timezone
from django.views.decorators.http import require_http_methods
from PIL import Image, ImageDraw, ImageFont

from maehai.core.errors import ApiError
from maehai.notifications.texts import order_url

from . import gateways, online, services
from .gateways.base import BadWebhook, ChargeStatus, GatewayFailure
from .gateways.fake import LATE, webhook
from .models import Payment, ReceivingAccount, SandboxCharge, SandboxTransfer

SALT = "sandbox-qr"


def qr_url(account: ReceivingAccount, amount_satang: int, payment: Payment | None = None) -> str:
    """What the sandbox puts in a QR: this account, this amount, for this payment. Like a real QR it stays good for ever."""
    key = signing.dumps([account.pk, amount_satang, payment.pk if payment else 0], salt=SALT, compress=True)
    return f"{settings.PUBLIC_API_URL}/api/sandbox/bank/{key}"


def _only_sandbox(view):
    @wraps(view)
    def inner(request, *args, **kw):
        if not gateways.is_sandbox():
            raise Http404
        return view(request, *args, **kw)
    return inner


baht = lambda satang: f"{satang / 100:,.2f}"


def _page(title: str, body: str, status: int = 200) -> HttpResponse:
    return HttpResponse(f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>TEST · {escape(title)}</title><style>
body{{margin:0;font:16px/1.6 system-ui,sans-serif;background:#f4f1fb;color:#221a33}} .bar{{background:#c8352b;color:#fff;padding:10px 16px;font-weight:700;text-align:center}}
main{{max-width:460px;margin:0 auto;padding:16px;display:grid;gap:14px}} .card{{background:#fff;border:1px solid #d9d2ea;border-radius:14px;padding:18px;display:grid;gap:12px}}
h1{{font-size:20px;margin:0}} h2{{font-size:16px;margin:0}} p{{margin:0}} button,.btn{{font:600 16px system-ui;min-height:46px;padding:0 16px;border-radius:10px;border:1px solid #5b3fa0;background:#5b3fa0;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;text-decoration:none;width:100%;box-sizing:border-box}}
.alt{{background:#fff;color:#5b3fa0}} input[type=text]{{font:18px system-ui;min-height:44px;width:100%;box-sizing:border-box;padding:0 12px;border:1px solid #857a9c;border-radius:8px}} label{{display:flex;gap:10px;align-items:center;min-height:36px}}
fieldset{{border:1px solid #d9d2ea;border-radius:10px;padding:8px 14px}} img{{max-width:100%;border:1px solid #d9d2ea;border-radius:8px}} table{{border-collapse:collapse;width:100%;font-size:14px}} td,th{{border-bottom:1px solid #d9d2ea;padding:6px;text-align:left}} .big{{font-size:30px;font-weight:700}}
</style><div class="bar">TEST: no real money moves</div><main>{body}</main></html>""", status=status)


def _form(request, inner: str) -> str:
    return f'<form method="post" class="card"><input type="hidden" name="csrfmiddlewaretoken" value="{get_token(request)}">{inner}</form>'


@_only_sandbox
@require_http_methods(["GET", "POST"])
def bank(request, key: str):
    """The bank app after scanning a QR."""
    try:
        account_id, amount, payment_id = signing.loads(key, salt=SALT)
    except signing.BadSignature:
        raise Http404 from None
    account = get_object_or_404(ReceivingAccount, pk=account_id)
    payment = Payment.objects.filter(pk=payment_id).first()
    if request.method == "POST":
        try:
            sent = round(float(request.POST.get("amount", "").replace(",", "")) * 100)
        except ValueError:
            sent = 0
        if not 0 < sent <= 100_000_000:
            return _page("Bank", '<div class="card"><p>Type an amount in baht.</p></div>', 400)
        if account.status == ReceivingAccount.Status.CLOSED:
            return _page("Bank", '<div class="card"><h1>Transfer refused</h1><p>The account behind this QR is closed.</p></div>', 409)
        t = SandboxTransfer.objects.create(payment=payment, account=account, amount_satang=sent, reference=f"{timezone.localtime():%Y%m%d%H%M%S}{secrets.token_hex(3).upper()}")
        return HttpResponseRedirect(f"/api/sandbox/transfer/{t.reference}")
    late = " This QR belongs to an account the shop has replaced." if account.status != ReceivingAccount.Status.ACTIVE else ""
    return _page("Bank", _form(request, f"""<h1>Pretend bank app</h1><p>To <b>{escape(account.account_name or "(no name)")}</b><br>{escape(str(account))}</p><p>{late}</p>
<p class="big">฿{baht(amount)}</p><label for="amount">Amount to send. Change it to pay too little or too much.</label><input type="text" id="amount" name="amount" inputmode="decimal" value="{amount / 100:.2f}">
<button>Send the money</button>"""))


def _slip(t: SandboxTransfer) -> bytes:
    """Always the same bytes for the same transfer, so sending it for two orders is caught like a real picture."""
    im = Image.new("RGB", (640, 900), "white")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 640, 110), fill="#5b3fa0")
    big, small = ImageFont.load_default(40), ImageFont.load_default(26)
    d.text((30, 32), "TEST SLIP", font=big, fill="white")
    rows = [("Amount", f"THB {baht(t.amount_satang)}"), ("To", f"{t.account.bank or 'PromptPay'} **{t.account.last4}"), ("Reference", t.reference),
            ("Time", f"{timezone.localtime(t.created_at):%Y-%m-%d %H:%M:%S}"), ("", "No real money was sent")]
    for i, (name, value) in enumerate(rows):
        d.text((30, 170 + i * 120), name, font=small, fill="#6b6280")
        d.text((30, 205 + i * 120), value, font=ImageFont.load_default(34), fill="black")
    out = io.BytesIO()
    im.save(out, "PNG")
    return out.getvalue()


@_only_sandbox
@require_http_methods(["GET", "POST"])
def transfer(request, reference: str):
    """A transfer that was made: its slip, and a shortcut for attaching it."""
    t = get_object_or_404(SandboxTransfer.objects.select_related("account", "payment__order"), reference=reference)
    if request.GET.get("slip"):
        response = HttpResponse(_slip(t), content_type="image/png")
        response["Content-Disposition"] = f'attachment; filename="slip-{t.reference}.png"'
        return response
    note = ""
    if request.method == "POST" and t.payment:
        try:
            services.submit_slip(t.payment, SimpleUploadedFile("slip.png", _slip(t), content_type="image/png"))
            return HttpResponseRedirect(order_url(t.payment.order))
        except ApiError as e:
            note = f'<div class="card"><p>The shop refused the slip: {escape(str(e))}</p></div>'
    back = f'<a class="btn alt" href="{escape(order_url(t.payment.order))}">Back to the order without sending it</a>' if t.payment else ""
    send = _form(request, "<h2>What next?</h2><button>Send this slip to the shop</button>" + back) if t.payment else '<div class="card"><p>This was a test of the account. Go back to the back office.</p></div>'
    return _page("Slip", f"""{note}<div class="card"><h1>Sent ฿{baht(t.amount_satang)}</h1><img alt="Slip" src="?slip=1"><a class="btn alt" href="?slip=1">Save the slip</a>
<p>Save it and attach it to another order to see how a used slip is refused.</p></div>{send}""")


OUTCOMES = {"approve": "Pays", "decline": "Declines", "no_funds": "Has not enough money"}
WEBHOOKS = {"once": "arrives", "twice": "arrives twice", "late": "comes a minute late", "lost": "never comes", "forged": "is forged by somebody else"}


@_only_sandbox
@require_http_methods(["GET", "POST"])
def truemoney(request, charge_id: str):
    """The TrueMoney app after the customer was sent there."""
    row = get_object_or_404(SandboxCharge, charge_id=charge_id)
    if row.status != ChargeStatus.PENDING or row.expires_at <= timezone.now():
        return _page("TrueMoney", f'<div class="card"><h1>This payment is over</h1><p>Status: {escape(row.status)}</p><a class="btn alt" href="{escape(row.return_url)}">Back to the shop</a></div>', 410)
    if request.method == "POST":
        outcome, hook = request.POST.get("outcome"), request.POST.get("webhook", "once")
        if outcome not in OUTCOMES or hook not in WEBHOOKS:
            return _page("TrueMoney", '<div class="card"><p>Choose what happens.</p></div>', 400)
        row.status = ChargeStatus.SUCCESSFUL if outcome == "approve" else ChargeStatus.FAILED
        row.failure = {"decline": GatewayFailure.DECLINED, "no_funds": GatewayFailure.NO_FUNDS}.get(outcome, "")
        row.webhook_at = timezone.now() + LATE if hook == "late" else None
        row.save()
        if hook in ("once", "twice", "forged"):
            headers, raw = webhook(row.charge_id, forged=hook == "forged")
            for _ in range(2 if hook == "twice" else 1):
                try:
                    online.receive_webhook(headers, raw)
                except BadWebhook:
                    pass
        if request.POST.get("stay"):
            return _page("TrueMoney", '<div class="card"><h1>Done</h1><p>The app was closed without going back to the shop.</p></div>')
        return HttpResponseRedirect(row.return_url)
    radios = lambda name, options: "".join(f'<label><input type="radio" name="{name}" value="{k}"{" checked" if i == 0 else ""}> {v}</label>' for i, (k, v) in enumerate(options.items()))
    return _page("TrueMoney", _form(request, f"""<h1>Pretend TrueMoney app</h1><p>{escape(row.description)}</p><p class="big">฿{baht(row.amount_satang)}</p>
<fieldset><legend>The customer</legend>{radios("outcome", OUTCOMES)}</fieldset><fieldset><legend>The message to the shop</legend>{radios("webhook", WEBHOOKS)}</fieldset>
<label><input type="checkbox" name="stay" value="1"> Close the app without going back to the shop</label><button>Continue</button><a class="btn alt" href="{escape(row.return_url)}">Leave without deciding</a>"""))


def send_late_webhooks() -> None:
    for row in SandboxCharge.objects.filter(webhook_at__lte=timezone.now()):
        SandboxCharge.objects.filter(pk=row.pk).update(webhook_at=None)
        online.receive_webhook(*webhook(row.charge_id))


@_only_sandbox
def statement(request):
    """The shop's side: what a bank app would list, to compare slips with. For signed-in staff."""
    if not request.user.is_staff:
        raise Http404
    rows = "".join(f'<tr><td>{timezone.localtime(t.created_at):%H:%M:%S}</td><td>{escape(str(t.account))}</td><td>{baht(t.amount_satang)}</td><td><a href="/api/sandbox/transfer/{t.reference}">{t.reference}</a></td></tr>'
                   for t in SandboxTransfer.objects.select_related("account").order_by("-id")[:100])
    return _page("Statement", f'<div class="card"><h1>Money that arrived</h1><table><tr><th>Time</th><th>Account</th><th>Baht</th><th>Reference</th></tr>{rows}</table></div>')


urlpatterns = [
    path("bank/<str:key>", bank), path("transfer/<str:reference>", transfer),
    path("truemoney/<str:charge_id>", truemoney), path("statement", statement),
]
