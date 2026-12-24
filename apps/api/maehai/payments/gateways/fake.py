"""A TrueMoney that runs on this server, for trying the whole flow without a contract. Behaves like the real thing where it
matters: the answer comes by a signed webhook that can be late, doubled, lost or forged."""
import base64
import json
import secrets
import time
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from maehai.payments.models import SandboxCharge

from .base import (
    BadWebhook,
    Charge,
    ChargeStatus,
    GatewayError,
    WebhookEvent,
    check_signature,
    sign,
)

SECRET = base64.b64encode(b"only for the sandbox").decode()
LATE = timedelta(seconds=60)


class FakeTrueMoney:
    min_satang, max_satang = 2_000, 5_000_000        # as Omise documents for truemoney_jumpapp

    def create(self, *, key, amount_satang, description, return_url, expires_at):
        if settings.SANDBOX_GATEWAY_DOWN:
            raise GatewayError("switched off for a test")
        row, _ = SandboxCharge.objects.get_or_create(key=key, defaults={
            "charge_id": f"chrg_fake_{secrets.token_hex(12)}", "amount_satang": amount_satang, "description": description, "return_url": return_url, "expires_at": expires_at})
        return self._charge(row)

    def fetch(self, charge_id):
        if settings.SANDBOX_GATEWAY_DOWN:
            raise GatewayError("switched off for a test")
        row = SandboxCharge.objects.filter(charge_id=charge_id).first()
        if row is None:
            raise GatewayError("no such charge")
        return self._charge(row)

    def read_webhook(self, headers, raw):
        check_signature(SECRET, headers, raw)
        try:
            body = json.loads(raw)
            return WebhookEvent(id=str(body["id"]), charge_id=str(body["data"]["id"]))
        except (ValueError, KeyError, TypeError):
            raise BadWebhook from None

    @staticmethod
    def _charge(row: SandboxCharge) -> Charge:
        status = ChargeStatus(row.status)
        if status == ChargeStatus.PENDING and row.expires_at <= timezone.now():
            status = ChargeStatus.EXPIRED
        return Charge(id=row.charge_id, status=status, amount_satang=row.amount_satang, expires_at=row.expires_at, failure=row.failure,
                      pay_url=f"{settings.PUBLIC_API_URL}/api/sandbox/truemoney/{row.charge_id}",
                      fee_satang=round(row.amount_satang * 0.0265 * 1.07) if status == ChargeStatus.SUCCESSFUL else None)


def webhook(charge_id: str, *, forged: bool = False) -> tuple[dict, bytes]:
    """The headers and body the service would send for this charge."""
    raw = json.dumps({"object": "event", "id": f"evnt_fake_{secrets.token_hex(8)}", "key": "charge.complete", "data": {"object": "charge", "id": charge_id}}).encode()
    timestamp = str(int(time.time()))
    secret = base64.b64encode(b"somebody else").decode() if forged else SECRET
    return {"Omise-Signature-Timestamp": timestamp, "Omise-Signature": sign(secret, timestamp, raw)}, raw
