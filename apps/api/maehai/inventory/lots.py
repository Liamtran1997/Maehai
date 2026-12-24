"""Which goods go off when. docs/specs/inventory.md, part 13.

Nobody picks lots by hand. Staff type the last good day when goods come in, and from there the lots follow the stock ledger:
every StockMovement calls `follow`. What leaves is taken to be the goods without a known date (they were here first), then
the lot that goes off soonest. So a lot is a good guess, not a count, and the sum of the lots is never more than the stock.

A day in `expires_on` is still good; the goods are expired from the day after. Expired goods are not sold online and not sent
to a branch. They stay on hand until somebody writes them off.
"""
from datetime import date, timedelta

from django.conf import settings
from django.db.models import F, Sum
from django.utils import timezone

from maehai.notifications import events as notify

from .models import DocumentLine, SlipLot, StockLevel, StockLot, StockMovement

R = StockMovement.Reason


def _lots(branch_id: int, variant_id: int):
    return StockLot.objects.filter(branch_id=branch_id, variant_id=variant_id, quantity__gt=0)


def _put(m: StockMovement, expires_on: date, quantity: int) -> None:
    if quantity > 0:
        lot, _ = StockLot.objects.get_or_create(branch_id=m.branch_id, variant_id=m.variant_id, expires_on=expires_on)
        StockLot.objects.filter(pk=lot.pk).update(quantity=F("quantity") + quantity)


def _leave(m: StockMovement) -> None:
    lots = list(_lots(m.branch_id, m.variant_id).select_for_update().order_by("expires_on"))
    if not lots:
        return
    today, need = timezone.localdate(), -m.delta
    undated = max(0, m.on_hand_after - m.delta - sum(lot.quantity for lot in lots))
    if m.reason in (R.WASTE, R.RETURN_OUT):
        order = [*lots, None]                                   # people take out what is off, or nearly
    else:
        order = [None, *(x for x in lots if x.expires_on >= today), *(x for x in lots if x.expires_on < today)]
    for lot in order:
        took = min(need, undated if lot is None else lot.quantity)
        need -= took
        if lot is None or not took:
            continue
        lot.quantity -= took
        lot.save(update_fields=["quantity"])
        if m.document_id and m.reason in (R.TRANSFER_OUT, R.RETURN_OUT):
            SlipLot.objects.create(document_id=m.document_id, variant_id=m.variant_id, expires_on=lot.expires_on, quantity=took)


def _on_slip(m: StockMovement) -> list[tuple[date, int]]:
    """The lots a slip carries, soonest first. Goods a branch refused travel back on a slip of their own: they are what is
    left of the transfer after the goods it kept."""
    own = SlipLot.objects.filter(document_id=m.document_id, variant_id=m.variant_id).order_by("expires_on")
    if own or not m.document.origin_id:
        return [(x.expires_on, x.quantity) for x in own]
    kept = int(DocumentLine.objects.filter(document_id=m.document.origin_id, variant_id=m.variant_id).aggregate(s=Sum("received"))["s"] or 0)
    left = []
    for x in SlipLot.objects.filter(document_id=m.document.origin_id, variant_id=m.variant_id).order_by("expires_on"):
        skip = min(kept, x.quantity)
        kept -= skip
        left.append((x.expires_on, x.quantity - skip))
    return left


def _arrive(m: StockMovement) -> None:
    if m.reason == R.RECEIVE:
        for day in DocumentLine.objects.filter(document_id=m.document_id, variant_id=m.variant_id).exclude(expires_on=None).values_list("expires_on", flat=True):
            _put(m, day, m.delta)
    elif m.reason in (R.TRANSFER_IN, R.TRANSFER_CANCEL, R.RETURN_IN):
        left = m.delta
        for day, quantity in _on_slip(m):
            took = min(left, quantity)
            _put(m, day, took)
            left -= took
    # Goods found in a count, or the opening balance, have no known date.


def follow(m: StockMovement) -> None:
    if m.delta < 0:
        _leave(m)
    elif m.delta > 0 and m.document_id:
        _arrive(m)
    _mark(m.branch_id, m.variant_id)


def _mark(branch_id: int, variant_id: int) -> None:
    """Keep StockLevel.expired in step: the shop asks it on every order, in the same UPDATE that reserves."""
    off = _lots(branch_id, variant_id).filter(expires_on__lt=timezone.localdate()).aggregate(s=Sum("quantity"))["s"] or 0
    StockLevel.objects.filter(branch_id=branch_id, variant_id=variant_id).exclude(expired=off).update(expired=off)


def expiring(branch_ids: set[int] | None, days: int):
    """Lots that are expired or will be within `days`, soonest first. branch_ids None = everywhere."""
    qs = StockLot.objects.filter(quantity__gt=0, expires_on__lte=timezone.localdate() + timedelta(days=days))
    if branch_ids is not None:
        qs = qs.filter(branch_id__in=branch_ids)
    return qs.select_related("branch", "variant__product").order_by("expires_on", "branch__sort_order", "variant__product__name")


def new_day() -> int:
    """Run every hour: midnight makes goods expired without anything moving. Tells each place once about each lot."""
    for branch_id, variant_id in StockLot.objects.filter(quantity__gt=0).values_list("branch_id", "variant_id").distinct():
        _mark(branch_id, variant_id)
    fresh: dict = {}
    for lot in expiring(None, settings.EXPIRY_WARNING_DAYS).filter(alerted_at=None):
        fresh.setdefault(lot.branch, []).append(lot)
    for branch, lots in fresh.items():
        notify.expiring(branch, lots)
        StockLot.objects.filter(pk__in=[x.pk for x in lots]).update(alerted_at=timezone.now())
    return sum(len(x) for x in fresh.values())


