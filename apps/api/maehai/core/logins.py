"""One way to check a staff password, for the back office and for /django-admin/. Wrong guesses at either count together."""
from django.contrib.auth import authenticate

from . import ratelimit
from .permissions import role_of


def staff_user(request, username: str, password: str):
    """The staff member, or None. Raises RateLimited after too many wrong guesses."""
    ip, name = ratelimit.client_ip(request), username.strip().lower()
    ratelimit.blocked("login_fail_ip", ip)
    ratelimit.blocked("login_fail_user", name)
    user = authenticate(request, username=username, password=password)
    # A valid password is not enough: the account must be an active staff member with a role.
    if user is None or not user.is_staff or role_of(user) is None:
        ratelimit.failed("login_fail_ip", ip)
        ratelimit.failed("login_fail_user", name)
        return None
    ratelimit.forgive("login_fail_user", name)
    return user
