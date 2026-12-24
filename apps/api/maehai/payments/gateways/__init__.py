from django.conf import settings
from django.utils.module_loading import import_string

from .base import Gateway


def is_sandbox() -> bool:
    return settings.PAYMENTS_MODE == "sandbox"


def truemoney() -> Gateway | None:
    """The service TrueMoney goes through. None = not connected yet, and customers are not offered it."""
    path = "maehai.payments.gateways.fake.FakeTrueMoney" if is_sandbox() else settings.TRUEMONEY_GATEWAY
    return import_string(path)() if path else None
