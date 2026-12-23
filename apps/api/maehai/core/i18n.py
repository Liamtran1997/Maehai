"""English for the customer site. Thai is the language of the shop and always the default.

A request is in English only when it carries `X-Language: en`. Accept-Language is ignored on purpose: many phones in
Thailand are set to English, and their owners still expect the Thai shop (docs/specs/english.md).

Only what is SENT BACK is translated. Orders, order events, audit entries and LINE messages are stored in Thai.
"""
from contextvars import ContextVar

from .translations import EN

HEADER = "X-Language"
_language: ContextVar[str] = ContextVar("maehai_language", default="th")


class LanguageMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        token = _language.set("en" if request.headers.get(HEADER, "").strip().lower() == "en" else "th")
        try:
            return self.get_response(request)
        finally:
            _language.reset(token)


def is_english() -> bool:
    return _language.get() == "en"


def tr(text: str, *args, **values) -> str:
    """A Thai text in the language of this request. `args` and `values` fill {0} and {name} after translating.
    A text without a translation stays Thai."""
    out = EN.get(text, text) if is_english() else text
    return out.format(*args, **values) if args or values else out


def localized(obj, field: str) -> str:
    """obj.<field>, or obj.<field>_en when the request is in English and staff filled it in."""
    return (is_english() and getattr(obj, f"{field}_en")) or getattr(obj, field)
