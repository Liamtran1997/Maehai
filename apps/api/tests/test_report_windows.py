"""Which days are looked at and compared. docs/specs/dashboard.md, part 4."""
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from maehai.core.errors import ApiError
from maehai.reports.windows import compared, current

BKK = ZoneInfo("Asia/Bangkok")
NOW = datetime(2026, 12, 24, 14, 0, tzinfo=BKK)
D = date.fromisoformat


def days(w):
    return (w.first.isoformat(), w.last.isoformat())


@pytest.mark.parametrize(("period", "first", "last"), [
    ("today", "2026-12-24", "2026-12-24"), ("yesterday", "2026-12-23", "2026-12-23"), ("last_7_days", "2026-12-18", "2026-12-24"),
    ("last_30_days", "2026-11-25", "2026-12-24"), ("this_month", "2026-12-01", "2026-12-24"), ("last_month", "2026-11-01", "2026-11-30")])
def test_periods(period, first, last):
    w = current(period, now=NOW)
    assert days(w) == (first, last)
    assert (w.until, w.end) == ((NOW, NOW) if last == "2026-12-24" else (None, datetime.combine(D(last) + timedelta(days=1), datetime.min.time(), BKK)))


@pytest.mark.parametrize(("compare", "first", "last"), [
    ("previous_period", "2026-11-07", "2026-11-30"), ("previous_month", "2026-11-01", "2026-11-24"), ("previous_year", "2025-12-01", "2025-12-24")])
def test_a_period_that_is_not_over_is_compared_up_to_the_same_time(compare, first, last):
    before = compared(current("this_month", now=NOW), compare, now=NOW)
    assert days(before) == (first, last)
    assert before.end == before.until == datetime.combine(D(last), datetime.min.time(), BKK) + timedelta(hours=14)


@pytest.mark.parametrize(("first", "last", "compare", "expected"), [
    ("2026-11-01", "2026-11-30", "previous_month", ("2026-10-01", "2026-10-31")),       # all of a month with all of a month
    ("2026-11-02", "2026-11-30", "previous_month", ("2026-10-02", "2026-10-30")),
    ("2026-03-31", "2026-03-31", "previous_month", ("2026-02-28", "2026-02-28")),
    ("2026-01-05", "2026-01-10", "previous_month", ("2025-12-05", "2025-12-10")),
    ("2024-02-29", "2024-02-29", "previous_year", ("2023-02-28", "2023-02-28")),
    ("2025-02-01", "2025-02-28", "previous_year", ("2024-02-01", "2024-02-29")),
    ("2026-01-01", "2026-01-03", "previous_period", ("2025-12-29", "2025-12-31"))])
def test_ends_of_months_and_years(first, last, compare, expected):
    before = compared(current("custom", D(first), D(last), now=NOW), compare, now=NOW)
    assert days(before) == expected and before.until is None


def test_the_last_day_of_a_month_is_not_a_whole_month_until_it_is_over():
    now = datetime(2026, 11, 30, 14, 0, tzinfo=BKK)
    assert days(compared(current("this_month", now=now), "previous_month", now=now)) == ("2026-10-01", "2026-10-30")


def test_just_after_midnight_belongs_to_the_new_day_in_thailand():
    now = datetime(2026, 11, 30, 17, 30, tzinfo=ZoneInfo("UTC"))                         # 00:30 on 1 December
    w = current("this_month", now=now)
    before = compared(w, "previous_month", now=now)
    assert days(w) == ("2026-12-01", "2026-12-01") and days(before) == ("2026-11-01", "2026-11-01")
    assert before.end - before.start == timedelta(minutes=30)


def test_chosen_days_to_compare_with():
    today = current("today", now=NOW)
    same_length = compared(today, "custom", D("2026-12-10"), D("2026-12-10"), now=NOW)
    assert same_length.until.hour == 14
    longer = compared(today, "custom", D("2026-12-01"), D("2026-12-10"), now=NOW)
    assert longer.until is None and longer.days == 10
    assert compared(today, "none", now=NOW) is None


@pytest.mark.parametrize(("first", "last", "code"), [
    (None, "2026-12-01", "REPORT_DATES_MISSING"), ("2026-12-01", None, "REPORT_DATES_MISSING"), ("2026-12-02", "2026-12-01", "REPORT_DATES_REVERSED"),
    ("2026-12-01", "2026-12-25", "REPORT_DATES_FUTURE"), ("2025-12-01", "2026-12-02", "REPORT_TOO_LONG")])
def test_days_that_cannot_be_reported(first, last, code):
    first, last = first and D(first), last and D(last)
    for ask in (lambda: current("custom", first, last, now=NOW), lambda: compared(current("today", now=NOW), "custom", first, last, now=NOW)):
        with pytest.raises(ApiError) as e:
            ask()
        assert e.value.status_code == 422 and e.value.body["code"] == code
    assert current("custom", D("2025-12-01"), D("2026-12-01"), now=NOW).days == 366
