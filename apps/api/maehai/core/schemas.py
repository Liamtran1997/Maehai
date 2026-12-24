"""Response parts that several apps use."""
from typing import Any

from ninja import Schema


class Notice(Schema):
    """A message in a response: see core/errors.py."""

    code: str
    detail: str
    params: dict[str, Any] = {}


class DiscountOut(Schema):
    kind: str                         # percent | amount | free_shipping
    value: int                        # percent, or satang off
    max_satang: int | None = None     # cap on a percent discount
