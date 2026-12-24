"""Stock counts (CNT-) and end-of-day counter sales.

A count is a slip with one line per counted item at one place:
  1. start      the slip lists every tracked size and every active material at the place
  2. count      staff type what they found; the system records what was on hand at that moment
  3. submit     if the counted figures are still true (nothing moved since they were typed), the total
                difference decides: within the branch's daily limit (limits.py) it is posted at once, more waits
  4. approve    by someone else than whoever started the slip (the owner may approve their own). The difference becomes a 'count' movement; a rejected count goes back to counting with a reason

Blind counting: the counter does not need the expected figure, the API only shows it to approvers.
"""
from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from ninja.errors import HttpError

from maehai.catalog.models import ProductVariant
from maehai.core.i18n import tr

from . import documents, limits, quantity
from . import messages as msg
from .models import (
    Branch,
    Document,
    DocumentLine,
    Material,
    MaterialLevel,
    MaterialMovement,
    StockLevel,
    StockMovement,
)
from .services import refresh_low_alert, still_somewhere


def _countable():
    """Tracked sizes on sale, and hidden ones that are not gone yet."""
    return ProductVariant.objects.filter(Q(is_active=True, product__is_active=True) | still_somewhere(), track_stock=True).select_related("product")


def _on_hand(branch: Branch, line: DocumentLine) -> Decimal:
    if line.variant_id:
        lv = StockLevel.objects.filter(branch=branch, variant_id=line.variant_id).first()
        return Decimal(lv.on_hand) if lv else Decimal(0)
    ml = MaterialLevel.objects.filter(branch=branch, material_id=line.material_id).first()
    return ml.on_hand if ml else Decimal(0)


@transaction.atomic
def start_count(*, branch: Branch, actor: str, note: str = "", skus: list[str] | None = None, materials: list[str] | None = None) -> Document:
    """Everything at the branch, or only the given items."""
    chosen = bool(skus or materials)
    sizes = list(_countable().filter(sku__in=skus or []) if chosen else _countable())
    stuff = list(Material.objects.filter(is_active=True, **({"code__in": materials or []} if chosen else {})))
    unknown = (set(skus or []) - {v.sku for v in sizes}) | (set(materials or []) - {m.code for m in stuff})
    if unknown:
        raise HttpError(422, tr(msg.CANNOT_COUNT, ", ".join(sorted(unknown))))
    doc = Document.objects.create(kind=Document.Kind.COUNT, status=Document.Status.COUNTING, to_branch=branch,
                                  note=note[:500], created_by=actor)
    documents._number(doc)
    for v in sizes:
        lv = StockLevel.objects.filter(branch=branch, variant=v).first()
        DocumentLine.objects.create(document=doc, variant=v, sent=Decimal(lv.on_hand) if lv else Decimal(0))
    for m in stuff:
        ml = MaterialLevel.objects.filter(branch=branch, material=m).first()
        DocumentLine.objects.create(document=doc, material=m, sent=ml.on_hand if ml else Decimal(0))
    return doc


def _check_counting(doc: Document) -> None:
    if doc.kind != Document.Kind.COUNT:
        raise HttpError(422, msg.NOT_A_COUNT)
    if doc.status != Document.Status.COUNTING:
        raise HttpError(409, msg.NOT_COUNTING)


@transaction.atomic
def record_counts(doc: Document, *, entries) -> Document:
    """Save what the counter found. Each figure is stamped with what was on hand at that moment."""
    _check_counting(doc)
    lines = {ln.id: ln for ln in doc.lines.select_related("variant__product", "material")}
    for e in entries or []:
        try:
            lid = int(e.get("line_id"))
        except (TypeError, ValueError):
            raise HttpError(422, msg.BAD_LINE) from None
        ln = lines.get(lid)
        if ln is None:
            raise HttpError(422, msg.LINE_NOT_IN_COUNT)
        value = quantity.parse(e.get("counted", ""))
        if value is None:
            raise HttpError(422, tr(msg.COUNTED_BAD, ln.item_name))
        if not value.is_finite() or value < 0 or value > quantity.MAX:
            raise HttpError(422, tr(msg.COUNTED_RANGE, ln.item_name))
        if quantity.too_fine(value):
            raise HttpError(422, tr(msg.COUNTED_TOO_FINE, ln.item_name))
        if ln.variant_id and not quantity.is_whole(value):
            raise HttpError(422, tr(msg.COUNTED_NOT_WHOLE, ln.item_name))
        ln.expected = _on_hand(doc.to_branch, ln)
        ln.counted = value.quantize(quantity.STEP)
        ln.counted_at = timezone.now()
        ln.save(update_fields=["expected", "counted", "counted_at"])
    return doc


def _moved_since(doc: Document, ln: DocumentLine) -> bool:
    if ln.counted_at is None:
        return False
    if ln.variant_id:
        return StockMovement.objects.filter(branch=doc.to_branch, variant_id=ln.variant_id, created_at__gt=ln.counted_at).exists()
    return MaterialMovement.objects.filter(branch=doc.to_branch, material_id=ln.material_id, created_at__gt=ln.counted_at).exists()


def variance(ln: DocumentLine) -> Decimal:
    return Decimal(ln.counted or 0) - Decimal(ln.expected or 0)


def _value(ln: DocumentLine) -> int:
    """The difference on a product line at list price, in satang, whichever way it goes."""
    return int(abs(variance(ln))) * ln.variant.price_satang


@transaction.atomic
def submit_count(doc: Document, *, actor: str) -> Document:
    _check_counting(doc)
    lines = list(doc.lines.select_related("variant__product", "material"))
    missing = [ln.item_name for ln in lines if ln.counted is None]
    if missing:
        raise HttpError(422, tr(msg.COUNT_INCOMPLETE, len(missing), missing[0]))
    stale = [ln.item_name for ln in lines if _moved_since(doc, ln)]
    if stale:
        raise HttpError(409, tr(msg.COUNT_STALE, ", ".join(stale[:5])))
    limits.lock(doc.to_branch)
    satang = sum(_value(ln) for ln in lines if ln.variant_id)
    units = sum((abs(variance(ln)) for ln in lines if ln.material_id), Decimal(0))
    if limits.fits(doc.to_branch, satang=satang, units=units):
        return _post(doc, actor=actor, self_approved=True)
    doc.status = Document.Status.PENDING_APPROVAL
    doc.save(update_fields=["status"])
    return doc


@transaction.atomic
def approve_count(doc: Document, *, actor: str, is_owner: bool) -> Document:
    if doc.kind != Document.Kind.COUNT or doc.status != Document.Status.PENDING_APPROVAL:
        raise HttpError(409, msg.NOT_WAITING_FOR_APPROVAL)
    if actor == doc.created_by and not is_owner:
        raise HttpError(403, msg.CANNOT_APPROVE_OWN)
    return _post(doc, actor=actor, self_approved=False)


@transaction.atomic
def reject_count(doc: Document, *, actor: str, reason: str) -> Document:
    if doc.kind != Document.Kind.COUNT or doc.status != Document.Status.PENDING_APPROVAL:
        raise HttpError(409, msg.NOT_WAITING_FOR_APPROVAL)
    reason = reason.strip()
    if not reason:
        raise HttpError(422, msg.RECOUNT_NEEDS_REASON)
    doc.status = Document.Status.COUNTING
    doc.review_note = reason[:300]
    doc.save(update_fields=["status", "review_note"])
    return doc


@transaction.atomic
def cancel_count(doc: Document, *, actor: str) -> Document:
    _check_counting(doc)
    doc.status = Document.Status.CANCELLED
    doc.closed_by, doc.closed_at = actor, timezone.now()
    doc.save(update_fields=["status", "closed_by", "closed_at"])
    return doc


def _post(doc: Document, *, actor: str, self_approved: bool) -> Document:
    """Write each difference into the ledger. Refuses if any item would drop below what orders already hold."""
    branch = doc.to_branch
    for ln in doc.lines.select_related("variant__product", "material"):
        diff = variance(ln)
        if diff == 0:
            continue
        if ln.variant_id:
            lv, _ = StockLevel.objects.get_or_create(branch=branch, variant_id=ln.variant_id)
            lv = StockLevel.objects.select_for_update().get(pk=lv.pk)
            new = lv.on_hand + int(diff)
            if new < lv.reserved:
                raise HttpError(409, tr(msg.COUNTED_BELOW_RESERVED, ln.item_name, lv.reserved))
            lv.on_hand = new
            lv.save(update_fields=["on_hand"])
            StockMovement.objects.create(branch=branch, variant_id=ln.variant_id, delta=int(diff), on_hand_after=new,
                                         reason=StockMovement.Reason.COUNT, document=doc, actor=actor, note=doc.number,
                                         value_satang=_value(ln), self_approved=self_approved)
            refresh_low_alert(branch, ln.variant, decreased=diff < 0)
        else:
            ml, _ = MaterialLevel.objects.get_or_create(branch=branch, material_id=ln.material_id)
            ml = MaterialLevel.objects.select_for_update().get(pk=ml.pk)
            new = ml.on_hand + diff
            if new < 0:
                raise HttpError(409, tr(msg.COUNTED_NEGATIVE, ln.item_name))
            ml.on_hand = new
            ml.save(update_fields=["on_hand"])
            MaterialMovement.objects.create(branch=branch, material_id=ln.material_id, delta=diff, on_hand_after=new,
                                            reason=MaterialMovement.Reason.COUNT, document=doc, actor=actor, note=doc.number,
                                            self_approved=self_approved)
    doc.status = Document.Status.POSTED
    doc.closed_by, doc.closed_at = actor, timezone.now()
    doc.save(update_fields=["status", "closed_by", "closed_at"])
    return doc


@transaction.atomic
def day_close(*, branch: Branch, sales: list[dict], actor: str, note: str = "") -> dict:
    """End of day at the counter: take the sizes sold over the counter off the shelf (reason counter_sale).
    Online orders already promised stay put: only what is free can be sold at the counter."""
    done = []
    for row in sales:
        sku = (row.get("sku") or "").strip()
        try:
            qty = int(row.get("sold"))
        except (TypeError, ValueError):
            raise HttpError(422, msg.BAD_SOLD_QUANTITY) from None
        if qty <= 0:
            continue
        v = ProductVariant.objects.select_related("product").filter(sku=sku).first()
        if v is None or not v.track_stock:
            raise HttpError(422, tr(msg.ITEM_NOT_TRACKED, sku))
        documents._take(branch, {"kind": "variant", "obj": v, "qty": Decimal(qty), "cost": None}, Decimal(qty),
                        StockMovement.Reason.COUNTER_SALE, None, actor)
        done.append({"sku": sku, "sold": qty})
    return {"branch": branch.code, "lines": done}
