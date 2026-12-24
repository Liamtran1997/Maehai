from django.contrib.auth import login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.middleware.csrf import get_token
from ninja import Router, Schema

from maehai.core.enums import Audit
from maehai.core.errors import ApiError, Message

from . import messages as msg
from . import ratelimit, two_step
from .auth import account_auth, requires
from .logins import staff_user
from .models import audit
from .permissions import ALL_BRANCH_ROLES, permissions_of, role_of

router = Router(tags=["auth"])


class LoginIn(Schema):
    username: str
    password: str
    code: str = ""                # from the app, or a recovery code. Asked for when the answer is TWO_STEP_REQUIRED


class MeOut(Schema):
    username: str
    display_name: str
    role: str
    permissions: list[str]
    must_change_password: bool
    two_step: bool
    two_step_advised: bool        # this account can do a lot and has only a password


class PasswordIn(Schema):
    current_password: str
    new_password: str


def me_out(user) -> dict:
    role = role_of(user)
    profile = getattr(user, "staff_profile", None)
    return {"username": user.get_username(), "display_name": (profile.display_name if profile else "") or user.get_username(),
            "role": role, "permissions": sorted(permissions_of(user)),
            "must_change_password": bool(profile and profile.must_change_password),
            "two_step": (on := two_step.of(user) is not None), "two_step_advised": not on and role in ALL_BRANCH_ROLES}


PASSWORD_PROBLEMS = {
    "password_too_short": msg.PASSWORD_TOO_SHORT,
    "password_too_common": msg.PASSWORD_TOO_COMMON,
    "password_entirely_numeric": msg.PASSWORD_ALL_DIGITS,
    "password_too_similar": msg.PASSWORD_TOO_SIMILAR,
}


def password_errors(user, password: str) -> list[Message]:
    """Why a password is refused. Empty list = acceptable."""
    try:
        validate_password(password, user)
        return []
    except ValidationError as e:
        return [PASSWORD_PROBLEMS.get(err.code, msg.PASSWORD_WEAK) for err in e.error_list]


@router.post("/login", response={200: MeOut, 401: dict})
def login_view(request, data: LoginIn):
    user = staff_user(request, data.username, data.password, data.code)
    login(request, user)
    return 200, me_out(user)


@router.post("/logout", auth=account_auth)
def logout_view(request):
    logout(request)
    return {"ok": True}


@router.get("/me", auth=account_auth, response=MeOut)
def me(request):
    return me_out(request.user)


@router.post("/change-password", auth=account_auth, response={200: MeOut, 400: dict, 422: dict})
def change_password(request, data: PasswordIn):
    user = request.user
    name = user.get_username().lower()
    ratelimit.blocked("login_fail_user", name)                  # guessing the current password is throttled like logging in
    if not user.check_password(data.current_password):
        ratelimit.failed("login_fail_user", name)
        return 400, msg.WRONG_CURRENT_PASSWORD.as_dict()
    if data.new_password == data.current_password:
        return 422, msg.PASSWORD_UNCHANGED.as_dict()
    errors = password_errors(user, data.new_password)
    if errors:
        return 422, msg.PASSWORD_REFUSED(problems=errors).as_dict()
    user.set_password(data.new_password)
    user.save(update_fields=["password"])
    update_session_auth_hash(request, user)                     # keep this browser logged in; every other session is signed out
    if getattr(user, "staff_profile", None):
        user.staff_profile.must_change_password = False
        user.staff_profile.save(update_fields=["must_change_password"])
    audit(request, Audit.PASSWORD_CHANGE, user.get_username())
    return 200, me_out(user)


class PasswordOnlyIn(Schema):
    password: str


class TwoStepStartOut(Schema):
    secret: str                   # for typing it in when the QR cannot be scanned
    link: str


class CodeIn(Schema):
    code: str


class TwoStepOnOut(Schema):
    me: MeOut
    recovery_codes: list[str]     # shown this once


class TwoStepOffIn(Schema):
    password: str
    code: str


PENDING = "two_step_secret"


def _check_password(user, password: str) -> None:
    """Somebody who walks up to an open back office must not be able to lock its owner out."""
    name = user.get_username().lower()
    ratelimit.blocked("login_fail_user", name)
    if not user.check_password(password):
        ratelimit.failed("login_fail_user", name)
        raise ApiError(400, msg.WRONG_CURRENT_PASSWORD)


@router.post("/two-step/start", auth=requires(None), response=TwoStepStartOut)
def two_step_start(request, data: PasswordOnlyIn):
    """A new secret. It counts for nothing until a code made with it comes back."""
    if two_step.of(request.user):
        raise ApiError(409, msg.TWO_STEP_ALREADY_ON)
    _check_password(request.user, data.password)
    request.session[PENDING] = secret = two_step.new_secret()
    return {"secret": secret, "link": two_step.app_link(request.user.get_username(), secret)}


@router.post("/two-step/on", auth=requires(None), response=TwoStepOnOut)
def two_step_on(request, data: CodeIn):
    if two_step.of(request.user):
        raise ApiError(409, msg.TWO_STEP_ALREADY_ON)
    secret = request.session.get(PENDING)
    if not secret:
        raise ApiError(409, msg.TWO_STEP_NOT_STARTED)
    if not two_step.is_code(secret, data.code):
        raise ApiError(422, msg.TWO_STEP_WRONG)
    codes = two_step.turn_on(request.user, secret, data.code)
    del request.session[PENDING]
    audit(request, Audit.TWO_STEP_ON, request.user.get_username())
    return {"me": me_out(request.user), "recovery_codes": codes}


@router.post("/two-step/off", auth=requires(None), response=MeOut)
def two_step_off(request, data: TwoStepOffIn):
    row = two_step.of(request.user)
    if row is None:
        raise ApiError(409, msg.TWO_STEP_OFF)
    _check_password(request.user, data.password)
    if not two_step.accept(request.user, data.code):
        ratelimit.failed("login_fail_user", request.user.get_username().lower())
        raise ApiError(400, msg.TWO_STEP_WRONG)
    row.delete()
    audit(request, Audit.TWO_STEP_OFF, request.user.get_username())
    return me_out(request.user)


@router.get("/csrf")
def csrf(request):
    """Sets the csrftoken cookie. The admin app sends its value back in the X-CSRFToken header on every write."""
    return {"csrf_token": get_token(request)}
