"""Who may see and act on which branch. Owners and managers see every branch; others only those assigned to them."""
from django.shortcuts import get_object_or_404

from maehai.catalog.models import ProductVariant
from maehai.core.auth import actor_of
from maehai.core.enums import Perm, Role
from maehai.core.errors import ApiError
from maehai.core.permissions import ALL_BRANCH_ROLES, has, role_of, visible_branch_ids

from . import messages as msg
from .models import Branch, Document


def visible_ids(request) -> set[int] | None:
    return visible_branch_ids(request.user)


def allowed_codes(request) -> set[str] | None:
    ids = visible_ids(request)
    if ids is None:
        return None
    return set(Branch.objects.filter(pk__in=ids).values_list("code", flat=True))


def check_branch(request, branch: Branch) -> None:
    ids = visible_ids(request)
    if ids is not None and branch.id not in ids:
        raise ApiError(403, msg.NOT_YOUR_BRANCH)


def get_branch(code: str) -> Branch:
    return get_object_or_404(Branch, code=code, is_active=True)


def branch_for(request, code: str) -> Branch:
    """The active branch with this code, if the person may work there."""
    branch = get_branch(code)
    check_branch(request, branch)
    return branch


def get_variant(sku: str) -> ProductVariant:
    return get_object_or_404(ProductVariant.objects.select_related("product"), sku=sku)


def visible_document(request, number: str) -> Document:
    doc = get_object_or_404(Document.objects.select_related("from_branch", "to_branch", "source", "origin"), number=number)
    ids = visible_ids(request)
    if ids is not None and not ({doc.from_branch_id, doc.to_branch_id} & ids):
        raise ApiError(404, msg.SLIP_NOT_FOUND)
    return doc


def is_manager(request) -> bool:
    return role_of(request.user) in ALL_BRANCH_ROLES


def is_approver(request) -> bool:
    return has(request.user, Perm.INVENTORY_APPROVE)


def is_owner(request) -> bool:
    return role_of(request.user) == Role.OWNER


def can_see_costs(request) -> bool:
    return has(request.user, Perm.INVENTORY_RECEIVE)


def check_other_person(request, doc: Document, reason: str) -> None:
    """Whoever sends goods does not also confirm that they arrived. Only the owner may, and must say why."""
    if actor_of(request) != doc.created_by:
        return
    if not is_owner(request):
        raise ApiError(403, msg.SENDER_CANNOT_RECEIVE)
    if not reason.strip():
        raise ApiError(422, msg.OWN_SLIP_NEEDS_REASON)
