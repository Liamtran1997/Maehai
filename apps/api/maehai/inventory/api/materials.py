"""Materials and supplies, and the sources goods come from."""
from decimal import Decimal

from django.shortcuts import get_object_or_404
from ninja import Router

from maehai.catalog.models import ProductVariant
from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm
from maehai.core.errors import ApiError
from maehai.core.models import audit

from .. import messages as msg
from .. import services
from ..access import allowed_codes, branch_for, is_approver
from ..models import Branch, Material, MaterialLevel, MaterialMovement, Source
from ..quantity import as_text
from ..schemas import (
    MaterialAdjustIn,
    MaterialIn,
    MaterialOut,
    MaterialStockOut,
    MaterialUpdate,
    SourceIn,
    SourceOut,
)
from ..serializers import material_out, material_stock_out, source_out

router = Router()


def _check_kind(model, kind: str) -> None:
    if kind not in model.Kind.values:
        raise ApiError(422, msg.BAD_KIND)


@router.get("/materials", response=list[MaterialOut], auth=requires(Perm.INVENTORY_VIEW))
def materials(request, include_inactive: bool = False):
    qs = Material.objects.all()
    if not include_inactive:
        qs = qs.filter(is_active=True)
    used = set(MaterialMovement.objects.values_list("material_id", flat=True).distinct())
    return [material_out(m, in_use=m.id in used) for m in qs]


@router.post("/materials", response={201: MaterialOut}, auth=requires(Perm.INVENTORY_RECEIVE))
def create_material(request, data: MaterialIn):
    _check_kind(Material, data.kind)
    if Material.objects.filter(code=data.code).exists():
        raise ApiError(409, msg.MATERIAL_CODE_TAKEN)
    if ProductVariant.objects.filter(sku=data.code).exists():
        raise ApiError(409, msg.CODE_IS_A_SKU)
    m = Material.objects.create(code=data.code, name=data.name.strip(), kind=data.kind, unit=data.unit.strip(),
                                low_stock_threshold=data.low_stock_threshold, note=data.note)
    audit(request, Audit.INVENTORY_MATERIAL_CREATE, m.code, f"{m.name} ({m.unit})")
    return 201, material_out(m, in_use=False)


@router.get("/materials/stock", response=list[MaterialStockOut], auth=requires(Perm.INVENTORY_VIEW))
def materials_stock(request):
    visible = allowed_codes(request)
    levels = {(ml.material_id, ml.branch.code): ml.on_hand for ml in MaterialLevel.objects.select_related("branch")}
    codes = [b.code for b in Branch.objects.filter(is_active=True) if visible is None or b.code in visible]
    return [material_stock_out(m, {c: levels.get((m.id, c), Decimal(0)) for c in codes})
            for m in Material.objects.filter(is_active=True)]


@router.post("/materials/adjust", response=MaterialStockOut, auth=requires(Perm.INVENTORY_ADJUST))
def adjust_material(request, data: MaterialAdjustIn):
    branch = branch_for(request, data.branch)
    m = get_object_or_404(Material, code=data.material_code, is_active=True)
    level, over = services.take_material(branch=branch, material=m, reason=data.reason, quantity=data.quantity, waste_kind=data.waste_kind,
                                         note=data.note, actor=actor_of(request), approver=is_approver(request))
    if over:
        audit(request, Audit.INVENTORY_WASTE_OVER_LIMIT, f"{m.code}@{branch.code}", data.note, quantity=as_text(data.quantity), unit=m.unit, waste_kind=data.waste_kind)
    return material_stock_out(m, {branch.code: level.on_hand})


@router.put("/materials/{code}", response=MaterialOut, auth=requires(Perm.INVENTORY_RECEIVE))
def update_material(request, code: str, data: MaterialUpdate):
    m = get_object_or_404(Material, code=code)
    _check_kind(Material, data.kind)
    m.name, m.kind, m.note = data.name.strip(), data.kind, data.note
    m.low_stock_threshold, m.is_active = data.low_stock_threshold, data.is_active
    m.save()
    used = MaterialMovement.objects.filter(material=m).exists()
    return material_out(m, in_use=used)


@router.get("/sources", response=list[SourceOut], auth=requires(Perm.INVENTORY_RECEIVE))
def sources(request, include_hidden: bool = False):
    qs = Source.objects.all() if include_hidden else Source.objects.filter(is_active=True)
    return [source_out(s) for s in qs]


@router.post("/sources", response={201: SourceOut}, auth=requires(Perm.INVENTORY_RECEIVE))
def create_source(request, data: SourceIn):
    _check_kind(Source, data.kind)
    s = Source.objects.create(name=data.name.strip(), kind=data.kind, phone=data.phone.strip(), note=data.note, is_active=data.is_active)
    return 201, source_out(s)


@router.put("/sources/{source_id}", response=SourceOut, auth=requires(Perm.INVENTORY_RECEIVE))
def update_source(request, source_id: int, data: SourceIn):
    s = get_object_or_404(Source, pk=source_id)
    _check_kind(Source, data.kind)
    s.name, s.kind, s.phone, s.note, s.is_active = data.name.strip(), data.kind, data.phone.strip(), data.note, data.is_active
    s.save()
    return source_out(s)
