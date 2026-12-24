"""Numbers on orders and slips."""
from datetime import datetime

from django.utils import timezone

BE_OFFSET = 543       # Buddhist era = Christian era + 543


def document_number(prefix: str, at: datetime, pk: int) -> str:
    """"MH-2569-000012", with the Buddhist year in Thailand: the shop's books use it."""
    return f"{prefix}-{timezone.localtime(at).year + BE_OFFSET}-{pk:06d}"
