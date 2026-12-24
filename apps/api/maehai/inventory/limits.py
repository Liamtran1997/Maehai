"""How much stock people at a branch may take off (or find) in a day before a manager has to look at it.

The limit is money: list price x units, everything added up without netting, per branch and Thai calendar day. It is
read from the ledger, so splitting a loss over several slips or people does not help. Materials have no reliable price
yet: they have their own limit, in units. See docs/specs/loss-prevention.md, part 2.
"""
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.conf import settings
from django.db.models import Sum
from django.db.models.functions import Abs
from django.utils import timezone

from .models import Branch, MaterialMovement, StockMovement

MATERIAL_UNITS = Decimal(20)


def lock(branch: Branch) -> None:
    """Call first, inside the transaction that writes: two people cannot both use the last of today's limit."""
    Branch.objects.select_for_update().get(pk=branch.pk)


def _today(model, branch: Branch):
    start = datetime.combine(timezone.localdate(), time.min, timezone.get_current_timezone())
    return model.objects.filter(branch=branch, self_approved=True, created_at__gte=start, created_at__lt=start + timedelta(days=1))


def used_satang(branch: Branch) -> int:
    return _today(StockMovement, branch).aggregate(s=Sum("value_satang"))["s"] or 0


def used_units(branch: Branch) -> Decimal:
    return _today(MaterialMovement, branch).filter(reason__in=(MaterialMovement.Reason.WASTE, MaterialMovement.Reason.COUNT)) \
        .aggregate(s=Sum(Abs("delta")))["s"] or Decimal(0)


def fits(branch: Branch, *, satang: int = 0, units: Decimal = Decimal(0)) -> bool:
    """Whether this much more may be written today without a second person."""
    return ((not satang or used_satang(branch) + satang <= settings.STOCK_SELF_APPROVE_SATANG)
            and (not units or used_units(branch) + units <= MATERIAL_UNITS))
