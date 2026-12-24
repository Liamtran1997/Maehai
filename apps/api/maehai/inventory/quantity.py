"""Amounts of stock. Products are whole pieces, materials may have up to three decimals."""
from decimal import Decimal, InvalidOperation

PIECE = "piece"          # the unit of every product; materials have the unit staff typed
STEP = Decimal("0.001")
MAX = Decimal(1_000_000)


def parse(value) -> Decimal | None:
    """What was typed as a number, or None. It may still be infinite, negative or too fine: the caller says what is allowed."""
    try:
        return Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        return None


def too_fine(value: Decimal) -> bool:
    return value.quantize(STEP) != value


def is_whole(value: Decimal) -> bool:
    return value == value.to_integral_value()


def as_text(value) -> str:
    """Plain decimal text without trailing zeros: 2 -> "2", 2.500 -> "2.5"."""
    return format(Decimal(value).normalize(), "f")
