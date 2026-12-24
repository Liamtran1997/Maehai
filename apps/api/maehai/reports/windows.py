"""Which days a report covers and which days it is compared with, in the shop's time zone.

Days that are not over yet are compared up to the same time of day: at 14:00, today against yesterday until 14:00.
"""
from calendar import monthrange
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from django.utils import timezone

from maehai.core.dates import day_range, day_start
from maehai.core.enums import ReportCompare, ReportPeriod
from maehai.core.errors import ApiError

from . import messages as msg

MAX_DAYS = 366


@dataclass(frozen=True)
class Window:
    """[start, end) covers the days first to last. `until` is set when it stops in the middle of the last one."""

    first: date
    last: date
    start: datetime
    end: datetime
    until: datetime | None = None

    @property
    def days(self) -> int:
        return (self.last - self.first).days + 1


def _window(first: date, last: date, until: datetime | None = None) -> Window:
    start, end = day_range(first, last)
    return Window(first, last, start, until or end, until)


def _chosen(first: date | None, last: date | None, today: date) -> tuple[date, date]:
    if first is None or last is None:
        raise ApiError(422, msg.REPORT_DATES_MISSING)
    if last < first:
        raise ApiError(422, msg.REPORT_DATES_REVERSED)
    if last > today:
        raise ApiError(422, msg.REPORT_DATES_FUTURE)
    if (last - first).days >= MAX_DAYS:
        raise ApiError(422, msg.REPORT_TOO_LONG(days=MAX_DAYS))
    return first, last


def _month_end(day: date) -> date:
    return day.replace(day=monthrange(day.year, day.month)[1])


def _months_back(day: date, months: int) -> date:
    """The same day of an earlier month, or that month's last day when it is shorter."""
    year, month = divmod(day.year * 12 + day.month - 1 - months, 12)
    return date(year, month + 1, min(day.day, monthrange(year, month + 1)[1]))


def current(period: str, first: date | None = None, last: date | None = None, *, now: datetime | None = None) -> Window:
    now = timezone.localtime(now)
    today = now.date()
    month_start = today.replace(day=1)
    if period == ReportPeriod.CUSTOM:
        first, last = _chosen(first, last, today)
    else:
        yesterday, before_month = today - timedelta(days=1), month_start - timedelta(days=1)
        first, last = {
            ReportPeriod.TODAY: (today, today),
            ReportPeriod.YESTERDAY: (yesterday, yesterday),
            ReportPeriod.LAST_7_DAYS: (today - timedelta(days=6), today),
            ReportPeriod.LAST_30_DAYS: (today - timedelta(days=29), today),
            ReportPeriod.THIS_MONTH: (month_start, today),
            ReportPeriod.LAST_MONTH: (before_month.replace(day=1), before_month),
        }[ReportPeriod(period)]
    return _window(first, last, now if last == today else None)


def compared(w: Window, compare: str, first: date | None = None, last: date | None = None, *, now: datetime | None = None) -> Window | None:
    """The window that `w` is compared with. None = nothing."""
    if compare == ReportCompare.NONE:
        return None
    now = timezone.localtime(now)
    if compare == ReportCompare.CUSTOM:
        first, last = _chosen(first, last, now.date())
        if w.until is None or (last - first).days + 1 != w.days:
            return _window(first, last, now if last == now.date() else None)       # other lengths: every day counts in full
    elif compare == ReportCompare.PREVIOUS_PERIOD:
        first, last = w.first - timedelta(days=w.days), w.first - timedelta(days=1)
    else:
        months = 12 if compare == ReportCompare.PREVIOUS_YEAR else 1
        whole = w.until is None and w.first.day == 1 and w.last == _month_end(w.last)
        first, last = _months_back(w.first, months), _months_back(w.last, months)
        if whole:
            last = _month_end(last)                          # all of November against all of October, not 30 of its days
    if w.until is None:
        return _window(first, last)
    return _window(first, last, day_start(last) + (w.until - day_start(w.last)))
