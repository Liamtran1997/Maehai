"""Whole days in the shop's time zone, as moments that can be compared with created_at and the like."""
from datetime import date, datetime, time, timedelta

from django.utils import timezone


def day_start(day: date) -> datetime:
    return datetime.combine(day, time.min, timezone.get_current_timezone())


def day_range(first: date, last: date) -> tuple[datetime, datetime]:
    """[start, end) covering both days completely."""
    return day_start(first), day_start(last + timedelta(days=1))
