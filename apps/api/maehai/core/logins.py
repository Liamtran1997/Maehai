"""One way to check who a member of staff is. Every wrong guess counts, whether at the password or at the code."""
from django.contrib.auth import authenticate

from . import messages as msg
from . import ratelimit, two_step
from .errors import ApiError
from .permissions import role_of


def staff_user(request, username: str, password: str, code: str = ""):
    """The staff member. Raises ApiError when this is not them, RateLimited after too many wrong guesses."""
    ip, name = ratelimit.client_ip(request), username.strip().lower()

    def wrong(message):
        ratelimit.failed("login_fail_ip", ip)
        ratelimit.failed("login_fail_user", name)
        return ApiError(401, message)

    ratelimit.blocked("login_fail_ip", ip)
    ratelimit.blocked("login_fail_user", name)
    user = authenticate(request, username=username, password=password)
    # A valid password is not enough: the account must be an active staff member with a role.
    if user is None or not user.is_staff or role_of(user) is None:
        raise wrong(msg.WRONG_LOGIN)
    if two_step.of(user):
        if not code.strip():
            raise ApiError(401, msg.TWO_STEP_REQUIRED)       # not a wrong guess: the form asks for the code next
        if not two_step.accept(user, code):
            raise wrong(msg.TWO_STEP_WRONG)
    ratelimit.forgive("login_fail_user", name)
    return user
