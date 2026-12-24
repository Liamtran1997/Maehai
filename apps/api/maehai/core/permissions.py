"""Who may do what in the back office.

Roles are fixed in code (not editable in the database) so the rules are reviewable, testable and cannot be
loosened by mistake. Every admin endpoint names the permission it needs; the server enforces it. The admin app only
hides buttons for tidiness.
"""
from ninja.security import SessionAuth

from maehai.core.enums import Perm, Role
from maehai.core.errors import ApiError

from . import messages as msg

# permission -> what it lets a person do (shown in the staff screen)
PERMISSIONS: dict[str, str] = {
    Perm.REPORTS_VIEW: "See promotion and campaign reports of the whole shop",
    Perm.REPORTS_BRANCH: "See the sales figures of the branches they may see",
    Perm.ORDERS_VIEW: "See orders, customer details and delivery addresses",
    Perm.ORDERS_CREATE: "Create orders for customers who ordered on LINE or by phone",
    Perm.ORDERS_QUOTE: "Set the delivery fee",
    Perm.ORDERS_FULFIL: "Prepare, ship and close orders, change the branch that fills them and the date",
    Perm.ORDERS_CANCEL: "Cancel unpaid orders",
    Perm.ORDERS_CANCEL_PAID: "Cancel orders that were paid (the money must be sent back by hand) and record refunds",
    Perm.PAYMENTS_REVIEW: "See transfer slips, confirm or reject payments",
    Perm.PAYMENTS_ACCOUNTS: "Choose the bank account that receives customers' money",
    Perm.CATALOG_VIEW: "See products, categories and promotions",
    Perm.COUPONS_VIEW: "See discount codes and their use (codes are money, so this is separate from seeing products)",
    Perm.CATALOG_EDIT: "Add and edit products, photos and categories",
    Perm.PRICING_MANAGE: "Change prices, create promotions and discount codes",
    Perm.INVENTORY_VIEW: "See stock and warehouse documents of their own branches",
    Perm.INVENTORY_ADJUST: "Write off waste, withdraw, count stock, mark sold out, set online quotas and create branch returns",
    Perm.INVENTORY_RECEIVE: "Receive goods into the central warehouse, manage sources and materials",
    Perm.INVENTORY_TRANSFER: "Create and cancel transfers from the central warehouse to branches",
    Perm.INVENTORY_RECEIVE_TRANSFER: "Check in goods sent to their own branch",
    Perm.INVENTORY_RECEIVE_RETURN: "Receive returns at the central warehouse and decide to restock or discard",
    Perm.INVENTORY_APPROVE: "Confirm receipt for a branch and see all warehouse reports",
    Perm.STAFF_MANAGE: "Manage staff, set permissions and see the activity log",
    Perm.CUSTOMERS_VIEW: "See who the customers are, what they bought and how much they spent",
    Perm.CLOSED_DAYS: "Choose the days on which the shop is closed",
    Perm.SYSTEM_HEALTH: "See when something in the background stops, and LINE messages that were not sent",
    Perm.CAMPAIGNS_EDIT: "Create and edit draft campaigns, upload pictures and animations, preview",
    Perm.CAMPAIGNS_PUBLISH: "Publish campaigns, edit live ones and end them early",
}

# Roles that see every branch. Everyone else sees only the branches assigned to them.
ALL_BRANCH_ROLES = {Role.OWNER, Role.MANAGER}

ROLES: dict[str, dict] = {
    Role.OWNER: {
        "label": Role.OWNER.label,
        "description": "Can do everything, including managing staff",
        "permissions": set(PERMISSIONS),
    },
    Role.MANAGER: {
        "label": Role.MANAGER.label,
        "description": "Can do everything except manage staff and choose the bank account",
        "permissions": set(PERMISSIONS) - {Perm.STAFF_MANAGE, Perm.PAYMENTS_ACCOUNTS},
    },
    Role.SALES: {
        "label": Role.SALES.label,
        "description": "Handles orders, delivery fees, slips and shipping. Can see products but not edit them",
        "permissions": {Perm.ORDERS_VIEW, Perm.ORDERS_CREATE, Perm.ORDERS_QUOTE, Perm.ORDERS_FULFIL, Perm.ORDERS_CANCEL, Perm.PAYMENTS_REVIEW,
                        Perm.CATALOG_VIEW, Perm.COUPONS_VIEW, Perm.INVENTORY_VIEW, Perm.CAMPAIGNS_EDIT, Perm.CAMPAIGNS_PUBLISH},
    },
    Role.WAREHOUSE: {
        "label": Role.WAREHOUSE.label,
        "description": "Prepares and ships goods, manages stock and transfer slips. Does not see money or payment slips",
        "permissions": {Perm.ORDERS_VIEW, Perm.ORDERS_FULFIL, Perm.CATALOG_VIEW, Perm.INVENTORY_VIEW, Perm.INVENTORY_ADJUST,
                        Perm.INVENTORY_TRANSFER, Perm.INVENTORY_RECEIVE_RETURN},
    },
    Role.BRANCH_MANAGER: {
        "label": Role.BRANCH_MANAGER.label,
        "description": "Runs one branch, ships and receives goods there. Sees that branch's sales, but no payment slips",
        "permissions": {Perm.REPORTS_BRANCH, Perm.ORDERS_VIEW, Perm.ORDERS_FULFIL, Perm.CATALOG_VIEW, Perm.INVENTORY_VIEW, Perm.INVENTORY_ADJUST,
                        Perm.INVENTORY_RECEIVE_TRANSFER},
    },
    Role.CONTENT: {
        "label": Role.CONTENT.label,
        "description": "Adds and edits products, photos and categories, but cannot change prices or promotions",
        "permissions": {Perm.CATALOG_VIEW, Perm.CATALOG_EDIT, Perm.INVENTORY_VIEW},
    },
}


def role_of(user) -> str | None:
    """A user's role. Superusers made with `createsuperuser` count as owner. Staff with no profile get nothing."""
    if not (user and user.is_authenticated and user.is_active):
        return None
    profile = getattr(user, "staff_profile", None)
    if profile is not None:
        return profile.role
    return Role.OWNER if user.is_superuser else None


def visible_branch_ids(user) -> set[int] | None:
    """Branches this person may see and act on. None = every branch."""
    role = role_of(user)
    if role in ALL_BRANCH_ROLES:
        return None
    profile = getattr(user, "staff_profile", None)
    if profile is None:
        return set()
    return set(profile.branches.values_list("id", flat=True))


def permissions_of(user) -> set[str]:
    role = role_of(user)
    return set(ROLES[role]["permissions"]) if role in ROLES else set()


def has(user, perm: str) -> bool:
    return perm in permissions_of(user)


def check(request, perm: str) -> None:
    """For rules that depend on the request body (for example: cancelling a paid order). Raises 403."""
    if not has(request.user, perm):
        raise ApiError(403, msg.FORBIDDEN)


class PermissionAuth(SessionAuth):
    """Session cookie + CSRF, and the logged-in person must hold `perm` (None = any active staff member).
    A person who must change their password is blocked everywhere except the account endpoints."""

    def __init__(self, perm: str | None, *, allow_password_change_pending: bool = False):
        super().__init__(csrf=True)
        self.perm = perm
        self.allow_pending = allow_password_change_pending

    def authenticate(self, request, key):
        user = getattr(request, "user", None)
        if role_of(user) is None or not user.is_staff:
            return None                                              # 401: not logged in as staff
        profile = getattr(user, "staff_profile", None)
        if profile is not None and profile.must_change_password and not self.allow_pending:
            raise ApiError(403, msg.MUST_CHANGE_PASSWORD)
        if self.perm is not None and self.perm not in permissions_of(user):
            raise ApiError(403, msg.FORBIDDEN)           # 403: logged in but not allowed
        return user


def requires(perm: str | None) -> PermissionAuth:
    return PermissionAuth(perm)


# For the account endpoints (me, logout, change password): any active staff member, even before changing a temporary password.
account_auth = PermissionAuth(None, allow_password_change_pending=True)
