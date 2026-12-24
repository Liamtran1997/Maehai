"""Warehouse objects as the plain dicts the API returns."""
from decimal import Decimal

from django.utils import timezone

from maehai.core.i18n import tr

from .counts import variance
from .models import Document, DocumentLine, Material, OnlineSale, Source, StockLevel, StockMovement


def level_out(code: str, lv: StockLevel | None, sold: int = 0) -> dict:
    if lv is None:
        return {"branch": code, "on_hand": 0, "reserved": 0, "available": 0, "online_quota": None, "online_sold_today": 0,
                "online_available": 0, "low_stock_threshold": None, "low_stock_line": StockLevel(low_stock_threshold=None).threshold}
    return {"branch": code, "on_hand": lv.on_hand, "reserved": lv.reserved, "available": lv.available,
            "online_quota": lv.online_quota, "online_sold_today": sold, "online_available": lv.online_available(sold),
            "low_stock_threshold": lv.low_stock_threshold, "low_stock_line": lv.threshold}


def sold_today(level_ids) -> dict[int, int]:
    return dict(OnlineSale.objects.filter(level_id__in=level_ids, day=timezone.localdate()).values_list("level_id", "units"))


def level_now(lv: StockLevel, code: str) -> dict:
    """A level that was just changed, with today's online sales."""
    return level_out(code, lv, sold_today([lv.id]).get(lv.id, 0))


def movement_out(m: StockMovement) -> dict:
    return {
        "created_at": m.created_at.isoformat(), "branch": m.branch.code, "sku": m.variant.sku,
        "product_name": m.variant.product.name, "variant_label": m.variant.label, "delta": m.delta,
        "on_hand_after": m.on_hand_after, "reason": m.reason, "reason_label": tr(m.get_reason_display()),
        "waste_kind_label": tr(m.get_waste_kind_display()) if m.waste_kind else "", "note": m.note,
        "order_number": m.order.number if m.order else None,
        "document_number": m.document.number if m.document_id else None, "actor": m.actor,
    }


def _low_line(m: Material) -> str | None:
    return str(m.low_stock_threshold) if m.low_stock_threshold is not None else None


def material_out(m: Material, *, in_use: bool) -> dict:
    return {"code": m.code, "name": m.name, "kind": m.kind, "kind_label": tr(m.get_kind_display()), "unit": m.unit,
            "low_stock_threshold": _low_line(m), "note": m.note, "is_active": m.is_active, "in_use": in_use}


def material_stock_out(m: Material, on_hand: dict[str, Decimal]) -> dict:
    """One material with what each branch (by code) has of it."""
    return {"code": m.code, "name": m.name, "kind": m.kind, "unit": m.unit, "low_stock_threshold": _low_line(m),
            "levels": [{"branch": code, "on_hand": str(on), "low": m.low_stock_threshold is not None and on <= m.low_stock_threshold}
                       for code, on in on_hand.items()]}


def source_out(s: Source) -> dict:
    return {"id": s.id, "name": s.name, "kind": s.kind, "kind_label": tr(s.get_kind_display()), "phone": s.phone,
            "note": s.note, "is_active": s.is_active}


def document_out(doc: Document) -> dict:
    return {
        "number": doc.number, "kind": doc.kind, "kind_label": tr(doc.get_kind_display()), "status": doc.status,
        "status_label": tr(doc.get_status_display()),
        "from_branch": doc.from_branch.code if doc.from_branch_id else None,
        "to_branch": doc.to_branch.code if doc.to_branch_id else None,
        "source": doc.source.name if doc.source_id else None,
        "origin": doc.origin.number if doc.origin_id else None,
        "supplier_ref": doc.supplier_ref, "vehicle": doc.vehicle, "carrier": doc.carrier, "note": doc.note,
        "cancel_reason": doc.cancel_reason, "review_note": doc.review_note, "created_by": doc.created_by,
        "created_at": doc.created_at.isoformat(), "sent_at": doc.sent_at.isoformat() if doc.sent_at else None,
        "closed_by": doc.closed_by, "closed_at": doc.closed_at.isoformat() if doc.closed_at else None,
        "substitute_reason": doc.substitute_reason, "line_count": doc.lines.count(),
        "overdue": doc.status in (Document.Status.SENT, Document.Status.SENT_BACK) and doc.sent_at is not None
        and (timezone.now() - doc.sent_at).total_seconds() > 24 * 3600,
    }


def line_out(ln: DocumentLine, show_expected: bool = False, show_cost: bool = False, blind: bool = False) -> dict:
    """blind: a stock count seen by someone who does not approve it; `sent` holds what the system had, so it is left out."""
    v, m = ln.variant, ln.material
    var = variance(ln) if ln.counted is not None else None
    return {
        "expected": str(ln.expected) if show_expected and ln.expected is not None else None,
        "counted": str(ln.counted) if ln.counted is not None else None,
        "variance": str(var) if show_expected and var is not None else None,
        "id": ln.id, "item_kind": "product" if v else "material",
        "sku": v.sku if v else None, "material_code": m.code if m else None,
        "name": (f"{v.product.name} ({v.label})" if v else m.name), "unit": "ชิ้น" if v else m.unit,
        "sent": "0" if blind else str(ln.sent), "received": str(ln.received) if ln.received is not None else None,
        "refused": str(ln.refused), "missing": str(ln.missing), "restocked": str(ln.restocked),
        "discarded": str(ln.discarded), "refuse_reason": ln.refuse_reason, "refuse_note": ln.refuse_note,
        "unit_cost_satang": ln.unit_cost_satang if show_cost else None,
    }


def document_detail(doc: Document, show_expected: bool = False, show_cost: bool = False) -> dict:
    lines = doc.lines.select_related("variant__product", "material").order_by("id")
    blind = doc.kind == Document.Kind.COUNT and not show_expected
    return {**document_out(doc), "lines": [line_out(ln, show_expected, show_cost, blind) for ln in lines]}
