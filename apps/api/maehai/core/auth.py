from .permissions import PermissionAuth, account_auth, requires

# Kept for the few callers that only need "any logged-in staff member".
staff_auth = requires(None)


def actor_of(request) -> str:
    """The signed-in person's username, as it is written into histories and slips."""
    return request.user.get_username()


__all__ = ["PermissionAuth", "account_auth", "actor_of", "requires", "staff_auth"]
