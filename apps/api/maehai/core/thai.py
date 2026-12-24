from datetime import date, datetime

from django.utils import timezone

BE_OFFSET = 543       # Buddhist era = Christian era + 543
THAI_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]


def thai_date(d: date) -> str:
    """12 ต.ค. 2569 (Buddhist era)."""
    return f"{d.day} {THAI_MONTHS[d.month - 1]} {d.year + BE_OFFSET}"


def document_number(prefix: str, at: datetime, pk: int) -> str:
    """"MH-2569-000012": numbers on orders and slips, with the Buddhist year in Thailand."""
    return f"{prefix}-{timezone.localtime(at).year + BE_OFFSET}-{pk:06d}"
