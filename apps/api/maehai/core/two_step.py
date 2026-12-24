"""Signing in with a password and a code from an app (Google Authenticator and the like). RFC 6238: 6 digits, 30 seconds.

docs/specs/staff-permissions.md, part 10. Ten recovery codes, each good for one sign-in, replace a lost phone.
"""
import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote

from django.db import transaction
from django.utils.crypto import salted_hmac

from .models import TwoStep

STEP = 30
RECOVERY_CODES = 10
_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"           # nothing that looks like something else


def new_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode()


def code_at(secret: str, step: int) -> str:
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    at = digest[-1] & 15
    return f"{(struct.unpack('>I', digest[at:at + 4])[0] & 0x7FFFFFFF) % 1_000_000:06}"


def _step_of(secret: str, code: str) -> int | None:
    """The 30 seconds this code belongs to. One step either way is allowed, for clocks that are a little off."""
    now = int(time.time()) // STEP
    return next((s for s in (now, now - 1, now + 1) if hmac.compare_digest(code_at(secret, s), code)), None)


def is_code(secret: str, code: str) -> bool:
    return _step_of(secret, _clean(code)) is not None


def _clean(code: str) -> str:
    return "".join(c for c in code.lower() if c.isascii() and c.isalnum())


def _hash(code: str) -> str:
    return salted_hmac("maehai.two_step.recovery", _clean(code), algorithm="sha256").hexdigest()


def app_link(username: str, secret: str) -> str:
    """What the QR says. The app shows "Maehai: username"."""
    return f"otpauth://totp/Maehai:{quote(username)}?secret={secret}&issuer=Maehai"


def of(user) -> TwoStep | None:
    return TwoStep.objects.filter(user=user).first()


def turn_on(user, secret: str, code: str) -> list[str]:
    """Returns the recovery codes. They are shown once; only their hashes are kept."""
    codes = ["-".join("".join(secrets.choice(_ALPHABET) for _ in range(5)) for _ in range(2)) for _ in range(RECOVERY_CODES)]
    TwoStep.objects.update_or_create(user=user, defaults={"secret": secret, "last_step": _step_of(secret, _clean(code)) or 0, "recovery": [_hash(c) for c in codes]})
    return codes


@transaction.atomic
def accept(user, code: str) -> bool:
    """True once for each code: one that somebody saw over a shoulder does not work a second time."""
    row = TwoStep.objects.select_for_update().get(user=user)
    code = _clean(code)
    if len(code) == 6 and code.isdigit():
        step = _step_of(row.secret, code)
        if step is None or step <= row.last_step:
            return False
        row.last_step = step
        row.save(update_fields=["last_step"])
        return True
    if _hash(code) not in row.recovery:
        return False
    row.recovery = [h for h in row.recovery if h != _hash(code)]
    row.save(update_fields=["recovery"])
    return True
