"""Warehouse slips: receipts, transfers to branches and returns."""
from django.shortcuts import get_object_or_404
from ninja import Router

from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm, Role
from maehai.core.errors import ApiError
from maehai.core.models import audit
from maehai.core.permissions import role_of

from .. import documents
from .. import messages as msg
from ..access import (
    branch_for,
    can_see_costs,
    check_branch,
    check_other_person,
    get_branch,
    is_approver,
    is_manager,
    visible_document,
    visible_ids,
)
from ..models import Document, Source
from ..schemas import (
    CancelIn,
    DocDetailOut,
    DocOut,
    ReceiptIn,
    ReceiveReturnIn,
    ReceiveTransferIn,
    StoreReturnIn,
    TransferIn,
)
from ..serializers import document_detail, document_out

router = Router()


def lines_in(lines) -> list[dict]:
    return [{"sku": ln.sku, "material_code": ln.material_code, "quantity": ln.quantity,
             "unit_cost_satang": ln.unit_cost_satang, "expires_on": ln.expires_on} for ln in lines]


@router.get("/documents", response=list[DocOut], auth=requires(Perm.INVENTORY_VIEW))
def list_documents(request, kind: str | None = None, status: str | None = None, branch: str | None = None, arriving: bool = False, limit: int = 50):
    """arriving: only what this person's branches still have to count in, as the dashboard counts it."""
    limit = max(1, min(limit, 200))
    qs = Document.objects.select_related("from_branch", "to_branch", "source", "origin")
    ids = visible_ids(request)
    if ids is not None:
        qs = qs.filter(from_branch_id__in=ids) | qs.filter(to_branch_id__in=ids)
    if kind:
        qs = qs.filter(kind=kind)
    if status:
        qs = qs.filter(status=status)
    if arriving:
        qs = qs.filter(status__in=Document.ON_THE_WAY)
        if ids is not None:
            qs = qs.filter(to_branch_id__in=ids)
    if branch:
        qs = qs.filter(from_branch__code=branch) | qs.filter(to_branch__code=branch)
    return [document_out(d) for d in qs.distinct()[:limit]]


@router.post("/documents/receipts", response={201: DocDetailOut}, auth=requires(Perm.INVENTORY_RECEIVE))
def create_receipt(request, data: ReceiptIn):
    source = get_object_or_404(Source, pk=data.source_id)
    check_branch(request, documents.central_branch())
    doc = documents.create_receipt(source=source, supplier_ref=data.supplier_ref, note=data.note,
                                   lines=lines_in(data.lines), actor=actor_of(request))
    return 201, document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/transfers", response={201: DocDetailOut}, auth=requires(Perm.INVENTORY_TRANSFER))
def create_transfer(request, data: TransferIn):
    central = documents.central_branch()
    check_branch(request, central)
    to = get_branch(data.to_branch)
    doc = documents.create_transfer(to_branch=to, vehicle=data.vehicle, carrier=data.carrier, note=data.note,
                                    lines=lines_in(data.lines), actor=actor_of(request))
    return 201, document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/{number}/cancel", response=DocDetailOut, auth=requires(Perm.INVENTORY_TRANSFER))
def cancel_transfer(request, number: str, data: CancelIn):
    doc = visible_document(request, number)
    doc = documents.cancel_transfer(doc, actor=actor_of(request), reason=data.reason, is_manager=is_manager(request))
    return document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/{number}/receive", response=DocDetailOut, auth=requires(Perm.INVENTORY_RECEIVE_TRANSFER))
def receive_transfer(request, number: str, data: ReceiveTransferIn):
    doc = visible_document(request, number)
    if doc.kind == Document.Kind.TRANSFER:
        check_branch(request, doc.to_branch)
    check_other_person(request, doc, data.substitute_reason)
    substitute = role_of(request.user) != Role.BRANCH_MANAGER
    if substitute and not data.substitute_reason.strip():
        raise ApiError(422, msg.SUBSTITUTE_NEEDS_REASON)
    lines = [{"line_id": ln.line_id, "received": str(ln.received), "reason": ln.reason, "note": ln.note} for ln in data.lines]
    doc = documents.receive_transfer(doc, actor=actor_of(request), lines=lines,
                                     substitute_reason=data.substitute_reason if substitute else "")
    if substitute:
        audit(request, Audit.INVENTORY_SUBSTITUTE_RECEIVE, doc.number, data.substitute_reason)
    return document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/returns", response={201: DocDetailOut}, auth=requires(Perm.INVENTORY_ADJUST))
def create_store_return(request, data: StoreReturnIn):
    branch = branch_for(request, data.branch)
    doc = documents.create_store_return(branch=branch, note=data.note, lines=lines_in(data.lines),
                                        actor=actor_of(request))
    return 201, document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/{number}/receive-return", response=DocDetailOut, auth=requires(Perm.INVENTORY_RECEIVE_RETURN))
def receive_return(request, number: str, data: ReceiveReturnIn):
    doc = visible_document(request, number)
    check_branch(request, doc.to_branch)
    check_other_person(request, doc, data.substitute_reason)
    lines = [{"line_id": ln.line_id, "restock": str(ln.restock), "discard": str(ln.discard)} for ln in data.lines]
    doc = documents.receive_return(doc, actor=actor_of(request), lines=lines)
    if doc.created_by == doc.closed_by:
        audit(request, Audit.INVENTORY_SUBSTITUTE_RECEIVE, doc.number, data.substitute_reason)
    return document_detail(doc, show_cost=can_see_costs(request))


@router.get("/documents/{number}", response=DocDetailOut, auth=requires(Perm.INVENTORY_VIEW))
def get_document(request, number: str):
    return document_detail(visible_document(request, number), show_expected=is_approver(request), show_cost=can_see_costs(request))
