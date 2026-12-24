"""Branches, stock levels, the CSV import and the movement history."""
from django.db.models import Q, Sum
from ninja import Router
from ninja.errors import HttpError

from maehai.catalog.models import ProductVariant
from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm
from maehai.core.models import audit
from maehai.core.permissions import check

from .. import messages as msg
from .. import services
from ..access import allowed_codes, branch_for, get_branch, get_variant, is_approver, visible_ids
from ..models import Branch, Document, DocumentLine, StockMovement, WasteKind
from ..schemas import (
    AdjustIn,
    ImportIn,
    ImportPreviewOut,
    ImportResultOut,
    LevelOut,
    LevelSettingsIn,
    LineGroupIn,
    MovementOut,
    PlaceSettingsOut,
    SoldOutIn,
    StockBranchOut,
    StockRowOut,
    TemplateOut,
    TrackIn,
)
from ..serializers import level_now, level_out, movement_out, sold_today

router = Router()


@router.get("/branches", response=list[StockBranchOut], auth=requires(Perm.INVENTORY_VIEW))
def branches(request):
    ids = visible_ids(request)
    qs = Branch.objects.filter(is_active=True)
    if ids is not None:
        qs = qs.filter(pk__in=ids)
    return qs


@router.get("/branches/settings", response=list[PlaceSettingsOut], auth=requires(Perm.INVENTORY_APPROVE))
def branch_settings(request):
    return Branch.objects.filter(is_active=True)


@router.put("/branches/{code}/line-group", response=PlaceSettingsOut, auth=requires(Perm.INVENTORY_APPROVE))
def set_line_group(request, code: str, data: LineGroupIn):
    """LINE group that gets this place's warehouse alerts. Empty = the shared staff group."""
    b = get_branch(code)
    b.line_group_id = data.line_group_id.strip()
    b.save(update_fields=["line_group_id"])
    audit(request, Audit.INVENTORY_LINE_GROUP, b.code, f"กลุ่ม LINE {'ตั้งค่าแล้ว' if b.line_group_id else 'ล้างแล้ว (ใช้กลุ่มกลาง)'}")
    return b


@router.get("/stock", response=list[StockRowOut], auth=requires(Perm.INVENTORY_VIEW))
def stock(request, q: str | None = None, tracked_only: bool = False):
    qs = ProductVariant.objects.filter(Q(is_active=True, product__is_active=True) | services.still_somewhere()) \
        .select_related("product").prefetch_related("stock_levels__branch")
    if q:
        qs = qs.filter(product__name__icontains=q)
    if tracked_only:
        qs = qs.filter(track_stock=True)
    visible = allowed_codes(request)
    order = [c for c in Branch.objects.filter(is_active=True).values_list("code", flat=True) if visible is None or c in visible]
    variants = list(qs.order_by("product__sort_order", "product__name", "sort_order"))
    sold = sold_today([lv.id for v in variants for lv in v.stock_levels.all()])
    transit_lines = DocumentLine.objects.filter(document__kind=Document.Kind.TRANSFER, document__status=Document.Status.SENT,
                                                variant__isnull=False)
    if visible is not None:
        transit_lines = transit_lines.filter(document__to_branch__code__in=visible)
    transit = dict(transit_lines.values("variant_id").annotate(total=Sum("sent")).values_list("variant_id", "total"))
    rows = []
    for v in variants:
        by_branch = {lv.branch.code: lv for lv in v.stock_levels.all()}
        rows.append({
            "sku": v.sku, "product_name": v.product.name, "variant_label": v.label, "track_stock": v.track_stock,
            "is_hidden": not (v.is_active and v.product.is_active),
            "levels": [level_out(c, by_branch.get(c), sold.get(by_branch[c].id, 0) if c in by_branch else 0) for c in order],
            "in_transit": int(transit.get(v.pk) or 0),
        })
    return rows


@router.post("/adjust", response=LevelOut, auth=requires(Perm.INVENTORY_ADJUST))
def adjust(request, data: AdjustIn):
    branch = branch_for(request, data.branch)
    if data.reason == StockMovement.Reason.COUNT:
        raise HttpError(422, msg.USE_A_COUNT)
    if data.reason == StockMovement.Reason.RECEIVE:
        raise HttpError(422, msg.USE_A_RECEIPT)
    if data.reason != StockMovement.Reason.WASTE:
        raise HttpError(422, msg.BAD_REASON)
    lv, over = services.write_off(branch=branch, variant=get_variant(data.sku), waste_kind=data.waste_kind, quantity=data.quantity,
                                  note=data.note, actor=actor_of(request), approver=is_approver(request))
    if over:
        audit(request, Audit.INVENTORY_WASTE_OVER_LIMIT, f"{data.sku}@{data.branch}", f"{data.quantity} ชิ้น · {WasteKind(data.waste_kind).label} {data.note}")
    return level_now(lv, data.branch)


@router.put("/levels", response=LevelOut, auth=requires(Perm.INVENTORY_ADJUST))
def level_settings(request, data: LevelSettingsIn):
    """Daily online quota and own low-stock line for one size at one branch."""
    branch = branch_for(request, data.branch)
    v = get_variant(data.sku)
    lv = services.set_level_settings(branch=branch, variant=v, online_quota=data.online_quota,
                                     low_stock_threshold=data.low_stock_threshold)
    audit(request, Audit.INVENTORY_LEVEL_SETTINGS, f"{data.sku}@{data.branch}",
          f"โควตาออนไลน์ {data.online_quota if data.online_quota is not None else 'ไม่จำกัด'}, "
          f"จุดเตือน {data.low_stock_threshold if data.low_stock_threshold is not None else 'ค่ากลาง'}")
    return level_now(lv, data.branch)


@router.post("/sold-out", response=LevelOut, auth=requires(Perm.INVENTORY_ADJUST))
def sold_out(request, data: SoldOutIn):
    """The counter sold the rest: stop online sales for this size at this branch now."""
    branch = branch_for(request, data.branch)
    lv = services.sold_out_at_counter(branch=branch, variant=get_variant(data.sku), note=data.note,
                                      actor=actor_of(request))
    return level_now(lv, data.branch)


@router.get("/import/template", response=TemplateOut, auth=requires(Perm.INVENTORY_APPROVE))
def import_template(request):
    return {"filename": "stock-template.csv", "csv": services.import_template(allowed_codes(request))}


@router.post("/import/preview", response=ImportPreviewOut, auth=requires(Perm.INVENTORY_APPROVE))
def import_preview(request, data: ImportIn):
    """Check a stock file and show what would change. Nothing is written."""
    return services.parse_import(data.csv, allowed_codes(request))


@router.post("/import/apply", response=ImportResultOut, auth=requires(Perm.INVENTORY_APPROVE))
def import_apply(request, data: ImportIn):
    result = services.apply_import(data.csv, actor=actor_of(request), allowed_branch_codes=allowed_codes(request))
    audit(request, Audit.INVENTORY_IMPORT, "stock csv", f"{result['rows']} แถว เปลี่ยน {result['changed']} รายการ")
    return result


@router.post("/variants/{sku}/track", response=StockRowOut, auth=requires(Perm.INVENTORY_ADJUST))
def set_tracking(request, sku: str, data: TrackIn):
    v = get_variant(sku)
    if not data.track:
        check(request, Perm.INVENTORY_APPROVE)
    if services.set_tracking(v, data.track):
        audit(request, Audit.INVENTORY_TRACK, sku, "เปิดนับสต็อก" if data.track else "ปิดนับสต็อก")
    return next(r for r in stock(request, q=None) if r["sku"] == sku)


@router.get("/movements", response=list[MovementOut], auth=requires(Perm.INVENTORY_VIEW))
def movements(request, sku: str | None = None, branch: str | None = None, limit: int = 50):
    limit = max(1, min(limit, 200))
    qs = StockMovement.objects.select_related("branch", "variant__product", "order", "document")
    ids = visible_ids(request)
    if ids is not None:
        qs = qs.filter(branch_id__in=ids)
    if sku:
        qs = qs.filter(variant__sku=sku)
    if branch:
        qs = qs.filter(branch__code=branch)
    return [movement_out(m) for m in qs[:limit]]
