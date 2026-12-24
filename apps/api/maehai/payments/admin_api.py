"""Where the money goes, for the owner only (Perm.PAYMENTS_ACCOUNTS)."""
from datetime import datetime

from django.conf import settings
from django.shortcuts import get_object_or_404
from ninja import Field, Router, Schema

from maehai.core import ratelimit
from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm
from maehai.core.errors import ApiError
from maehai.core.models import audit

from . import accounts, gateways, services
from . import messages as msg
from .models import MethodSwitch, PaymentMethod, ReceivingAccount
from .promptpay import PromptPayIdType

router = Router(tags=["admin-payments"])


class AccountIn(Schema):
    id_type: PromptPayIdType
    promptpay_id: str = Field(max_length=20)
    bank: str = Field(min_length=1, max_length=60)
    account_name: str = Field(min_length=1, max_length=120)


class DescribeIn(Schema):
    bank: str = Field(min_length=1, max_length=60)
    account_name: str = Field(min_length=1, max_length=120)


class AccountOut(Schema):
    id: int
    id_type: str
    promptpay_id: str
    bank: str
    account_name: str
    status: str
    name_checked_at: datetime | None
    activated_at: datetime | None
    activated_by: str
    retired_at: datetime | None
    close_from: datetime | None      # a replaced account can be closed from this moment
    slips_waiting: int


class TestQrOut(Schema):
    amount_satang: int
    qr_payload: str


class SwitchIn(Schema):
    password: str
    reason: str = Field(min_length=1, max_length=200)


class ReasonIn(Schema):
    reason: str = Field(min_length=1, max_length=200)


def _out(a: ReceivingAccount) -> dict:
    fields = ("id", "id_type", "promptpay_id", "bank", "account_name", "status", "name_checked_at", "activated_at", "activated_by", "retired_at")
    return {**{f: getattr(a, f) for f in fields}, "close_from": accounts.close_from(a), "slips_waiting": a.slips_waiting}


def _get(account_id: int) -> ReceivingAccount:
    return get_object_or_404(accounts.listed(), pk=account_id)


@router.get("/payment-accounts", response=list[AccountOut], auth=requires(Perm.PAYMENTS_ACCOUNTS))
def list_accounts(request):
    return [_out(a) for a in accounts.listed()]


@router.post("/payment-accounts", response={201: AccountOut}, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def add_account(request, data: AccountIn):
    a = accounts.add(**data.dict(), actor=actor_of(request))
    audit(request, Audit.PAYMENT_ACCOUNT_ADD, str(a), a.account_name)
    return 201, _out(_get(a.pk))


@router.delete("/payment-accounts/{account_id}", response={204: None}, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def delete_account(request, account_id: int):
    accounts.delete(_get(account_id))
    return 204, None


@router.post("/payment-accounts/{account_id}/describe", response=AccountOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def describe(request, account_id: int, data: DescribeIn):
    a = accounts.describe(_get(account_id), **data.dict())
    audit(request, Audit.PAYMENT_ACCOUNT_ADD, str(a), a.account_name)
    return _out(_get(account_id))


@router.get("/payment-accounts/{account_id}/test-qr", response=TestQrOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def test_qr(request, account_id: int):
    """One baht into this account, to see the name in a bank app before customers do."""
    a = _get(account_id)
    return {"amount_satang": accounts.TEST_SATANG, "qr_payload": services.payload_for(a, accounts.TEST_SATANG)}


@router.post("/payment-accounts/{account_id}/name-checked", response=AccountOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def name_checked(request, account_id: int):
    accounts.name_checked(_get(account_id))
    return _out(_get(account_id))


@router.post("/payment-accounts/{account_id}/activate", response=AccountOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def activate(request, account_id: int, data: SwitchIn):
    """Asks for the password again: a computer left open must not be enough to redirect the shop's money."""
    who = request.user.get_username().lower()
    ratelimit.blocked("account_password_user", who)
    if not request.user.check_password(data.password):
        ratelimit.failed("account_password_user", who)
        raise ApiError(403, msg.WRONG_PASSWORD)
    ratelimit.blocked("account_switch", "shop")
    new, old = accounts.activate(_get(account_id), actor=actor_of(request))
    ratelimit.failed("account_switch", "shop")            # counts switches that happened
    audit(request, Audit.PAYMENT_ACCOUNT_SWITCH, str(new), data.reason, old=str(old) if old else "")
    return _out(_get(account_id))


@router.post("/payment-accounts/{account_id}/block", response=AccountOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def block(request, account_id: int, data: ReasonIn):
    """No password and no limit: in an emergency every second counts, and stopping cannot send money anywhere."""
    a = accounts.block(_get(account_id), actor=actor_of(request))
    audit(request, Audit.PAYMENT_ACCOUNT_BLOCK, str(a), data.reason)
    return _out(_get(account_id))


@router.post("/payment-accounts/{account_id}/close", response=AccountOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def close(request, account_id: int):
    a = accounts.close(_get(account_id))
    audit(request, Audit.PAYMENT_ACCOUNT_CLOSE, str(a))
    return _out(_get(account_id))


class MethodOut(Schema):
    method: str
    enabled: bool
    ready: bool          # False: nothing behind it yet (no account, no payment service), so customers do not see it even when enabled


class MethodsOut(Schema):
    test_mode: bool
    statement_url: str | None        # sandbox: what the pretend bank received
    methods: list[MethodOut]


class MethodIn(Schema):
    enabled: bool


def _methods() -> dict:
    ready = {PaymentMethod.PROMPTPAY: ReceivingAccount.objects.filter(status=ReceivingAccount.Status.ACTIVE).exists(),
             PaymentMethod.TRUEMONEY: gateways.truemoney() is not None}
    return {"test_mode": gateways.is_sandbox(), "statement_url": f"{settings.PUBLIC_API_URL}/api/sandbox/statement" if gateways.is_sandbox() else None,
            "methods": [{"method": m.value, "enabled": services.is_on(m), "ready": ready[m]} for m in PaymentMethod]}


@router.get("/payment-methods", response=MethodsOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def list_methods(request):
    return _methods()


@router.put("/payment-methods/{method}", response=MethodsOut, auth=requires(Perm.PAYMENTS_ACCOUNTS))
def switch_method(request, method: PaymentMethod, data: MethodIn):
    """Customers who already have a QR or a TrueMoney page open can still finish."""
    MethodSwitch.objects.update_or_create(method=method, defaults={"enabled": data.enabled})
    audit(request, Audit.PAYMENT_METHOD_SWITCH, method.value, enabled=data.enabled)
    return _methods()
