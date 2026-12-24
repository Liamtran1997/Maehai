"""What an online payment service has to offer. TrueMoney goes through one; which company it is stays behind this file
(docs/specs/payments.md, part 14). The fake one and, later, the real one have to pass the same tests."""
import base64
import binascii
import hashlib
import hmac
import time
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Protocol

from django.db import models


class GatewayError(Exception):
    """The service did not answer, or not in a way we understand. Nothing is known about the payment."""


class BadWebhook(Exception):
    """Not signed by the service. Never looked at any further."""


class ChargeStatus(StrEnum):
    PENDING = "pending"
    SUCCESSFUL = "successful"
    FAILED = "failed"
    EXPIRED = "expired"


class GatewayFailure(models.TextChoices):
    """Why a payment did not go through, in words every service can be mapped to."""

    DECLINED = "declined", "The customer declined"
    NO_FUNDS = "no_funds", "Not enough money in the wallet"
    UNAVAILABLE = "unavailable", "The service could not be reached"
    OTHER = "other", "Another reason"


@dataclass(frozen=True)
class Charge:
    id: str
    status: ChargeStatus
    amount_satang: int
    pay_url: str = ""                       # where the customer agrees
    expires_at: datetime | None = None
    fee_satang: int | None = None
    failure: str = ""


@dataclass(frozen=True)
class WebhookEvent:
    id: str
    charge_id: str


class Gateway(Protocol):
    min_satang: int
    max_satang: int

    def create(self, *, key: str, amount_satang: int, description: str, return_url: str, expires_at: datetime) -> Charge:
        """key: the same key never makes two charges."""

    def fetch(self, charge_id: str) -> Charge: ...

    def read_webhook(self, headers, raw: bytes) -> WebhookEvent:
        """Raises BadWebhook unless the signature is right. Says only which charge to look at: the answer is always fetched."""


MAX_AGE_SECONDS = 300


def sign(secret: str, timestamp: str, raw: bytes) -> str:
    return hmac.new(base64.b64decode(secret), timestamp.encode() + b"." + raw, hashlib.sha256).hexdigest()


def check_signature(secret: str, headers, raw: bytes) -> None:
    """HMAC-SHA256 over "<timestamp>.<body>", the way Omise signs. While a secret is being replaced two signatures come along."""
    timestamp, given = headers.get("Omise-Signature-Timestamp", ""), headers.get("Omise-Signature", "")
    try:
        fresh = abs(time.time() - int(timestamp)) <= MAX_AGE_SECONDS
        expected = sign(secret, timestamp, raw)
    except (ValueError, binascii.Error):
        raise BadWebhook from None
    if not fresh or not any(hmac.compare_digest(expected.encode(), s.strip().encode()) for s in given.split(",")):
        raise BadWebhook
