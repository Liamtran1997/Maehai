"""PromptPay numbers: which ones are real, and the QR made from them (docs/specs/payments.md, part 3.1)."""
import re

from django.db import models
from promptpay import qrcode

from maehai.core.errors import ApiError

from . import messages as msg


class PromptPayIdType(models.TextChoices):
    TAX_ID = "tax_id", "Tax ID"
    NATIONAL_ID = "national_id", "National ID"
    PHONE = "phone", "Mobile phone"


def _check_digit_ok(digits: str) -> bool:
    """The last digit of a Thai 13-digit number (people and companies) is computed from the first twelve."""
    total = sum(int(d) * (13 - i) for i, d in enumerate(digits[:12]))
    return int(digits[12]) == (11 - total % 11) % 10


def clean_id(id_type: str, raw: str) -> str:
    """The digits of a PromptPay number. The QR library turns any text into a QR, so a typing mistake must stop here."""
    digits = re.sub(r"[\s-]", "", raw)
    if id_type == PromptPayIdType.PHONE:
        ok = re.fullmatch(r"0[689]\d{8}", digits)
    else:
        ok = re.fullmatch(r"\d{13}", digits) and _check_digit_ok(digits)
    if not ok:
        raise ApiError(422, msg.BAD_PROMPTPAY_ID)
    return digits


def guess_type(digits: str) -> str:
    if len(digits) == 10:
        return PromptPayIdType.PHONE
    return PromptPayIdType.TAX_ID if digits.startswith("0") else PromptPayIdType.NATIONAL_ID


def qr_payload(promptpay_id: str, amount_satang: int) -> str:
    return qrcode.generate_payload(promptpay_id, amount_satang / 100)
