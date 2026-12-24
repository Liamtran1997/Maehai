"""How the API says no.

    raise ApiError(409, msg.BELOW_RESERVED(reserved=4))

    409 {"code": "BELOW_RESERVED", "detail": "Stock cannot go below 4…", "params": {"reserved": 4}}

`code` and `params` are for the front ends, which hold the wording in Thai and English. `detail` is English for logs and
developers. Values keep their own type: money in satang under a name ending in _satang, statuses as their enum value.
"""
from dataclasses import dataclass, field, replace
from decimal import Decimal
from typing import Any

from ninja.errors import HttpError


def _plain(value: Any) -> Any:
    """Something JSON can carry: 2.500 becomes "2.5", messages inside messages become dicts."""
    if isinstance(value, Message):
        return value.as_dict()
    if isinstance(value, Decimal):
        return format(value.normalize(), "f")
    if isinstance(value, list | tuple):
        return [_plain(v) for v in value]
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    return value


def _readable(value: Any) -> str:
    if isinstance(value, list | tuple):
        return ", ".join(_readable(v) for v in value)
    if isinstance(value, dict):
        return value["detail"] if "detail" in value else " ".join(str(v) for v in value.values())
    return str(value)


@dataclass(frozen=True)
class Message:
    code: str
    text: str
    params: dict[str, Any] = field(default_factory=dict)

    def __call__(self, **params) -> "Message":
        """The same message with its values filled in."""
        return replace(self, params={k: _plain(v) for k, v in params.items()})

    @property
    def detail(self) -> str:
        return self.text.format(**{k: _readable(v) for k, v in self.params.items()}) if self.params else self.text

    def as_dict(self) -> dict[str, Any]:
        return {"code": self.code, "detail": self.detail, "params": self.params}


class ApiError(HttpError):
    """A refusal with a code. Use this instead of HttpError."""

    def __init__(self, status_code: int, message: Message):
        super().__init__(status_code, message.detail)
        self.body = message.as_dict()
