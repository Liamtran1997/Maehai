"""Stock counts, and counter sales at the end of the day."""
from ninja import Router

from maehai.core.auth import requires
from maehai.core.models import audit

from .. import counts
from ..access import branch_for, check_branch, is_approver, is_owner, visible_document
from ..schemas import CountStartIn, DayCloseIn, DocDetailOut, ReasonIn, RecordCountsIn
from ..serializers import document_detail

router = Router()


@router.post("/counts", response={201: DocDetailOut}, auth=requires("inventory.adjust"))
def start_count(request, data: CountStartIn):
    branch = branch_for(request, data.branch)
    doc = counts.start_count(branch=branch, actor=request.user.get_username(), note=data.note,
                             skus=data.skus, materials=data.material_codes)
    return 201, document_detail(doc, show_expected=is_approver(request))


@router.put("/counts/{number}/lines", response=DocDetailOut, auth=requires("inventory.adjust"))
def record_counts(request, number: str, data: RecordCountsIn):
    doc = visible_document(request, number)
    check_branch(request, doc.to_branch)
    doc = counts.record_counts(doc, entries=[{"line_id": e.line_id, "counted": e.counted} for e in data.lines])
    return document_detail(doc, show_expected=is_approver(request))


@router.post("/counts/{number}/submit", response=DocDetailOut, auth=requires("inventory.adjust"))
def submit_count(request, number: str):
    doc = visible_document(request, number)
    check_branch(request, doc.to_branch)
    doc = counts.submit_count(doc, actor=request.user.get_username())
    return document_detail(doc, show_expected=is_approver(request))


@router.post("/counts/{number}/approve", response=DocDetailOut, auth=requires("inventory.approve"))
def approve_count(request, number: str):
    doc = visible_document(request, number)
    doc = counts.approve_count(doc, actor=request.user.get_username(), is_owner=is_owner(request))
    audit(request, "inventory.count_approve", doc.number, f"ปรับสต็อกตามใบนับ ({doc.to_branch.name})")
    return document_detail(doc, show_expected=True)


@router.post("/counts/{number}/reject", response=DocDetailOut, auth=requires("inventory.approve"))
def reject_count(request, number: str, data: ReasonIn):
    doc = visible_document(request, number)
    doc = counts.reject_count(doc, actor=request.user.get_username(), reason=data.reason)
    audit(request, "inventory.count_reject", doc.number, data.reason)
    return document_detail(doc, show_expected=True)


@router.post("/counts/{number}/cancel", response=DocDetailOut, auth=requires("inventory.adjust"))
def cancel_count(request, number: str):
    doc = visible_document(request, number)
    check_branch(request, doc.to_branch)
    return document_detail(counts.cancel_count(doc, actor=request.user.get_username()))


@router.post("/branches/{code}/day-close", auth=requires("inventory.adjust"))
def day_close(request, code: str, data: DayCloseIn):
    """Counter sales for the day, taken off the shelf at this branch."""
    branch = branch_for(request, code)
    result = counts.day_close(branch=branch, sales=[{"sku": ln.sku, "sold": ln.sold} for ln in data.lines],
                              actor=request.user.get_username())
    audit(request, "inventory.day_close", branch.code, f"ขายหน้าร้าน {len(result['lines'])} รายการ")
    return result
