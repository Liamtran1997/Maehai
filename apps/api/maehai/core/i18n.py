"""Which language the shop's own content is read in: product names, descriptions, campaign texts.

The shop types these in Thai, with English beside them if somebody filled it in. A request is in English only when it
carries `X-Language: en`. Accept-Language is ignored on purpose: many phones in Thailand are set to English, and their
owners still expect the Thai shop (docs/specs/english.md).

This is not for messages and labels. The API sends those as codes, and the front ends put them into words.
"""
from contextvars import ContextVar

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


def localized(obj, field: str) -> str:
    """obj.<field>, or obj.<field>_en when the request is in English and staff filled it in."""
    return (is_english() and getattr(obj, f"{field}_en")) or getattr(obj, field)
