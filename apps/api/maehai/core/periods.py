"""Rules that promotions and coupons share: when they run and how much they may take off."""
from datetime import datetime

from maehai.core.errors import ApiError

from . import messages as msg
from .enums import RunState

MAX_PERCENT = 90


def run_state(*, is_active: bool, starts_at: datetime, ends_at: datetime | None, now: datetime) -> RunState:
    if not is_active:
        return RunState.OFF
    if starts_at > now:
        return RunState.SCHEDULED
    if ends_at and ends_at <= now:
        return RunState.ENDED
    return RunState.RUNNING


def check_percent(value: int) -> None:
    if not 1 <= value <= MAX_PERCENT:
        raise ApiError(422, msg.BAD_PERCENT)


def check_period(starts_at: datetime, ends_at: datetime | None) -> None:
    if ends_at and ends_at <= starts_at:
        raise ApiError(422, msg.END_BEFORE_START)
