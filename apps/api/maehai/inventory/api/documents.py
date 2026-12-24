"""Warehouse slips: receipts, transfers to branches and returns."""
from django.shortcuts import get_object_or_404
from ninja import Router
from ninja.errors import HttpError

from maehai.core.auth import requires
from maehai.core.models import audit
from maehai.core.permissions import role_of

from .. import documents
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
             "unit_cost_satang": ln.unit_cost_satang} for ln in lines]


@router.get("/documents", response=list[DocOut], auth=requires("inventory.view"))
def list_documents(request, kind: str | None = None, status: str | None = None, branch: str | None = None, limit: int = 50):
    limit = max(1, min(limit, 200))
    qs = Document.objects.select_related("from_branch", "to_branch", "source", "origin")
    ids = visible_ids(request)
    if ids is not None:
        qs = qs.filter(from_branch_id__in=ids) | qs.filter(to_branch_id__in=ids)
    if kind:
        qs = qs.filter(kind=kind)
    if status:
        qs = qs.filter(status=status)
    if branch:
        qs = qs.filter(from_branch__code=branch) | qs.filter(to_branch__code=branch)
    return [document_out(d) for d in qs.distinct()[:limit]]


@router.post("/documents/receipts", response={201: DocDetailOut}, auth=requires("inventory.receive"))
def create_receipt(request, data: ReceiptIn):
    source = get_object_or_404(Source, pk=data.source_id)
    check_branch(request, documents.central_branch())
    doc = documents.create_receipt(source=source, supplier_ref=data.supplier_ref, note=data.note,
                                   lines=lines_in(data.lines), actor=request.user.get_username())
    return 201, document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/transfers", response={201: DocDetailOut}, auth=requires("inventory.transfer"))
def create_transfer(request, data: TransferIn):
    central = documents.central_branch()
    check_branch(request, central)
    to = get_branch(data.to_branch)
    doc = documents.create_transfer(to_branch=to, vehicle=data.vehicle, carrier=data.carrier, note=data.note,
                                    lines=lines_in(data.lines), actor=request.user.get_username())
    return 201, document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/{number}/cancel", response=DocDetailOut, auth=requires("inventory.transfer"))
def cancel_transfer(request, number: str, data: CancelIn):
    doc = visible_document(request, number)
    doc = documents.cancel_transfer(doc, actor=request.user.get_username(), reason=data.reason, is_manager=is_manager(request))
    return document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/{number}/receive", response=DocDetailOut, auth=requires("inventory.receive_transfer"))
def receive_transfer(request, number: str, data: ReceiveTransferIn):
    doc = visible_document(request, number)
    if doc.kind == Document.Kind.TRANSFER:
        check_branch(request, doc.to_branch)
    check_other_person(request, doc, data.substitute_reason)
    substitute = role_of(request.user) != "branch_manager"
    if substitute and not data.substitute_reason.strip():
        raise HttpError(422, "ผู้ที่ไม่ใช่ผู้จัดการสาขานี้ต้องระบุเหตุผลที่รับแทน")
    lines = [{"line_id": ln.line_id, "received": str(ln.received), "reason": ln.reason, "note": ln.note} for ln in data.lines]
    doc = documents.receive_transfer(doc, actor=request.user.get_username(), lines=lines,
                                     substitute_reason=data.substitute_reason if substitute else "")
    if substitute:
        audit(request, "inventory.substitute_receive", doc.number, data.substitute_reason)
    return document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/returns", response={201: DocDetailOut}, auth=requires("inventory.adjust"))
def create_store_return(request, data: StoreReturnIn):
    branch = branch_for(request, data.branch)
    doc = documents.create_store_return(branch=branch, note=data.note, lines=lines_in(data.lines),
                                        actor=request.user.get_username())
    return 201, document_detail(doc, show_cost=can_see_costs(request))


@router.post("/documents/{number}/receive-return", response=DocDetailOut, auth=requires("inventory.receive_return"))
def receive_return(request, number: str, data: ReceiveReturnIn):
    doc = visible_document(request, number)
    check_branch(request, doc.to_branch)
    check_other_person(request, doc, data.substitute_reason)
    lines = [{"line_id": ln.line_id, "restock": str(ln.restock), "discard": str(ln.discard)} for ln in data.lines]
    doc = documents.receive_return(doc, actor=request.user.get_username(), lines=lines)
    if doc.created_by == doc.closed_by:
        audit(request, "inventory.substitute_receive", doc.number, data.substitute_reason)
    return document_detail(doc, show_cost=can_see_costs(request))


@router.get("/documents/{number}", response=DocDetailOut, auth=requires("inventory.view"))
def get_document(request, number: str):
    return document_detail(visible_document(request, number), show_expected=is_approver(request), show_cost=can_see_costs(request))
