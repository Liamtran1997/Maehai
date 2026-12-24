"""Owner-only staff management and the audit trail."""
import re
from typing import Any

from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from ninja import Field, Router, Schema

from maehai.core.auth import actor_of
from maehai.core.enums import Audit, Perm, Role
from maehai.core.errors import ApiError

from . import messages as msg
from .api import password_errors
from .auth import requires
from .models import AuditLog, StaffProfile, TwoStep, audit
from .permissions import ALL_BRANCH_ROLES, PERMISSIONS, ROLES

User = get_user_model()
router = Router(tags=["admin-staff"])
MANAGE = requires(Perm.STAFF_MANAGE)

USERNAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,29}$")


class StaffOut(Schema):
    id: int
    username: str
    display_name: str
    role: str
    is_active: bool
    must_change_password: bool
    two_step: bool
    last_login: str | None
    created_at: str
    branch_codes: list[str] = []


class StaffIn(Schema):
    username: str
    display_name: str = Field(default="", max_length=80)
    role: str
    password: str
    branch_codes: list[str] = []


class StaffUpdate(Schema):
    display_name: str = Field(default="", max_length=80)
    role: str
    is_active: bool
    branch_codes: list[str] = []


class ResetIn(Schema):
    password: str


class RoleOut(Schema):
    key: str
    permissions: list[str]


class RolesOut(Schema):
    roles: list[RoleOut]
    permissions: list[str]


class AuditOut(Schema):
    created_at: str
    actor: str
    action: str
    target: str
    detail: str                  # what staff typed, or a name. Entries from before 24/12/2026 may hold a whole Thai sentence
    data: dict[str, Any]
    ip: str


def _out(p: StaffProfile) -> dict:
    u = p.user
    return {"id": u.id, "username": u.get_username(), "display_name": p.display_name, "role": p.role,
            "is_active": u.is_active, "must_change_password": p.must_change_password,
            "two_step": hasattr(u, "two_step"),
            "last_login": u.last_login.isoformat() if u.last_login else None, "created_at": p.created_at.isoformat(),
            "branch_codes": sorted(p.branches.values_list("code", flat=True)) if p.pk else []}


def _apply_branches(p: StaffProfile, role: str, codes: list[str]) -> None:
    """Which places a person works with. Owners and managers see all places, so nothing is stored for them.
    A branch manager works with exactly one store."""
    from maehai.inventory.models import Branch

    if role in ALL_BRANCH_ROLES:
        p.branches.clear()
        return
    wanted = list(Branch.objects.filter(code__in=set(codes), is_active=True))
    if len(wanted) != len(set(codes)):
        raise ApiError(422, msg.UNKNOWN_BRANCHES)
    if role == Role.BRANCH_MANAGER:
        if len(wanted) != 1 or wanted[0].kind != Branch.Kind.STORE:
            raise ApiError(422, msg.BRANCH_MANAGER_NEEDS_ONE_STORE)
    p.branches.set(wanted)


def _ensure_superuser_profiles() -> None:
    """A superuser made with `createsuperuser` is an owner (see role_of) but has no profile yet.
    Give each one a profile, so the staff list and the last-owner guard both see them."""
    for u in get_user_model().objects.filter(is_superuser=True, staff_profile__isnull=True):
        StaffProfile.objects.create(user=u, role=Role.OWNER, display_name=Role.OWNER.label, created_by="createsuperuser")


def _active_owners() -> int:
    _ensure_superuser_profiles()
    return StaffProfile.objects.filter(role=Role.OWNER, user__is_active=True).count()


@router.get("/roles", auth=MANAGE, response=RolesOut)
def roles(request):
    return {"roles": [{"key": k, "permissions": sorted(v["permissions"])} for k, v in ROLES.items()], "permissions": list(PERMISSIONS)}


@router.get("/staff", auth=MANAGE, response=list[StaffOut])
def list_staff(request):
    _ensure_superuser_profiles()
    return [_out(p) for p in StaffProfile.objects.select_related("user__two_step").order_by("user__username")]


@router.post("/staff", auth=MANAGE, response={201: StaffOut})
@transaction.atomic
def create_staff(request, data: StaffIn):
    username = data.username.strip().lower()
    if not USERNAME_RE.match(username):
        raise ApiError(422, msg.BAD_USERNAME)
    if data.role not in ROLES:
        raise ApiError(422, msg.BAD_ROLE)
    if User.objects.filter(username__iexact=username).exists():
        raise ApiError(409, msg.USERNAME_TAKEN)
    user = User(username=username, is_staff=True)
    errors = password_errors(user, data.password)
    if errors:
        raise ApiError(422, msg.PASSWORD_REFUSED(problems=errors))
    user.set_password(data.password)
    user.save()
    p = StaffProfile.objects.create(user=user, role=data.role, display_name=data.display_name.strip(),
                                    must_change_password=True, created_by=actor_of(request))
    _apply_branches(p, data.role, data.branch_codes)
    audit(request, Audit.STAFF_CREATE, username, role=data.role)
    return 201, _out(p)


@router.put("/staff/{user_id}", auth=MANAGE, response=StaffOut)
@transaction.atomic
def update_staff(request, user_id: int, data: StaffUpdate):
    p = get_object_or_404(StaffProfile.objects.select_related("user"), user_id=user_id)
    if data.role not in ROLES:
        raise ApiError(422, msg.BAD_ROLE)
    if p.user_id == request.user.id and (data.role != p.role or not data.is_active):
        raise ApiError(409, msg.CANNOT_DEMOTE_YOURSELF)
    leaving_owner = p.role == Role.OWNER and p.user.is_active and (data.role != Role.OWNER or not data.is_active)
    if leaving_owner and _active_owners() <= 1:
        raise ApiError(409, msg.LAST_OWNER)
    changes = {}
    if data.role != p.role:
        changes["role"] = [p.role, data.role]
    if data.is_active != p.user.is_active:
        changes["active"] = data.is_active
    before = sorted(p.branches.values_list("code", flat=True))
    p.role, p.display_name = data.role, data.display_name.strip()
    p.save()
    _apply_branches(p, data.role, data.branch_codes)
    after = sorted(p.branches.values_list("code", flat=True))
    if before != after:
        changes["branches"] = [before, after]
    p.user.is_active = data.is_active
    p.user.save(update_fields=["is_active"])
    if changes:
        audit(request, Audit.STAFF_UPDATE, p.user.get_username(), **changes)
    return _out(p)


@router.post("/staff/{user_id}/reset-password", auth=MANAGE, response=StaffOut)
@transaction.atomic
def reset_password(request, user_id: int, data: ResetIn):
    p = get_object_or_404(StaffProfile.objects.select_related("user"), user_id=user_id)
    if p.user_id == request.user.id:
        raise ApiError(409, msg.OWN_PASSWORD_ELSEWHERE)
    errors = password_errors(p.user, data.password)
    if errors:
        raise ApiError(422, msg.PASSWORD_REFUSED(problems=errors))
    p.user.set_password(data.password)           # changing the hash signs this person out of every device
    p.user.save(update_fields=["password"])
    p.must_change_password = True
    p.save(update_fields=["must_change_password"])
    audit(request, Audit.STAFF_RESET_PASSWORD, p.user.get_username())
    return _out(p)


@router.post("/staff/{user_id}/reset-two-step", auth=MANAGE, response=StaffOut)
def reset_two_step(request, user_id: int):
    """For somebody who lost the phone and the recovery codes. Make sure it is really them who asks."""
    p = get_object_or_404(StaffProfile.objects.select_related("user"), user_id=user_id)
    if p.user_id == request.user.id:
        raise ApiError(409, msg.OWN_TWO_STEP_ELSEWHERE)
    if not TwoStep.objects.filter(user_id=user_id).delete()[0]:
        raise ApiError(409, msg.TWO_STEP_OFF)
    audit(request, Audit.TWO_STEP_RESET, p.user.get_username())
    return _out(get_object_or_404(StaffProfile.objects.select_related("user"), user_id=user_id))


@router.get("/audit", auth=MANAGE, response=list[AuditOut])
def audit_log(request, action: str | None = None, limit: int = 100):
    qs = AuditLog.objects.all()
    if action:
        qs = qs.filter(action__startswith=action)
    return [{"created_at": a.created_at.isoformat(), "actor": a.actor, "action": a.action, "target": a.target, "detail": a.detail, "data": a.data, "ip": a.ip}
            for a in qs[: max(1, min(limit, 500))]]
