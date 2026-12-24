"""Who may do what in the back office.

Roles are fixed in code (not editable in the database) so the rules are reviewable, testable and cannot be
loosened by mistake. Every admin endpoint names the permission it needs; the server enforces it. The admin app only
hides buttons for tidiness.
"""
from ninja.errors import HttpError
from ninja.security import SessionAuth

from maehai.core.enums import Perm, Role

from . import messages as msg

# permission -> what it lets a person do (shown in the staff screen)
PERMISSIONS: dict[str, str] = {
    Perm.REPORTS_VIEW: "ดูยอดขายและรายงาน",
    Perm.ORDERS_VIEW: "ดูคำสั่งซื้อ ข้อมูลลูกค้า และที่อยู่จัดส่ง",
    Perm.ORDERS_CREATE: "สร้างออเดอร์แทนลูกค้าที่สั่งทาง LINE หรือโทรศัพท์",
    Perm.ORDERS_QUOTE: "แจ้งค่าจัดส่ง",
    Perm.ORDERS_FULFIL: "จัดเตรียม ส่ง และปิดคำสั่งซื้อ เปลี่ยนสาขาที่จัดสินค้า",
    Perm.ORDERS_CANCEL: "ยกเลิกคำสั่งซื้อที่ยังไม่ชำระเงิน",
    Perm.ORDERS_CANCEL_PAID: "ยกเลิกคำสั่งซื้อที่ชำระเงินแล้ว (ต้องคืนเงินเอง) และบันทึกการคืนเงิน",
    Perm.PAYMENTS_REVIEW: "ดูสลิปโอนเงิน ยืนยันหรือปฏิเสธการชำระเงิน",
    Perm.CATALOG_VIEW: "ดูสินค้า หมวดหมู่ และโปรโมชัน",
    Perm.COUPONS_VIEW: "ดูรายการโค้ดส่วนลดและประวัติการใช้ (โค้ดคือเงิน จึงแยกจากสิทธิ์ดูสินค้า)",
    Perm.CATALOG_EDIT: "เพิ่มและแก้ไขสินค้า รูปภาพ และหมวดหมู่",
    Perm.PRICING_MANAGE: "แก้ราคา สร้างโปรโมชันและโค้ดส่วนลด",
    Perm.INVENTORY_VIEW: "ดูสต็อกสินค้าและเอกสารคลังของสาขาที่ได้รับมอบหมาย",
    Perm.INVENTORY_ADJUST: "ตัดของเสีย เบิกใช้ นับสต็อก หมดหน้าร้าน ตั้งโควตาออนไลน์ และสร้างใบคืนจากสาขา",
    Perm.INVENTORY_RECEIVE: "รับของจากแหล่งสินค้าเข้าคลังกลาง จัดการแหล่งสินค้าและรายการวัตถุดิบ",
    Perm.INVENTORY_TRANSFER: "สร้างและยกเลิกใบส่งสินค้าจากคลังกลางไปสาขา",
    Perm.INVENTORY_RECEIVE_TRANSFER: "ตรวจรับสินค้าที่ส่งมาถึงสาขาของตัวเอง",
    Perm.INVENTORY_RECEIVE_RETURN: "รับใบคืนสินค้าเข้าคลังกลาง และตัดสินใจเข้าสต็อกหรือทิ้ง",
    Perm.INVENTORY_APPROVE: "ยืนยันรับแทนสาขา และดูรายงานคลังทั้งหมด",
    Perm.STAFF_MANAGE: "จัดการพนักงาน กำหนดสิทธิ์ และดูประวัติการใช้งาน",
    Perm.CAMPAIGNS_EDIT: "สร้างและแก้ไขแคมเปญที่ยังเป็นร่าง อัปโหลดรูปและภาพเคลื่อนไหว ดูตัวอย่าง",
    Perm.CAMPAIGNS_PUBLISH: "เผยแพร่แคมเปญ แก้แคมเปญที่กำลังแสดง และจบแคมเปญก่อนกำหนด",
}

# Roles that see every branch. Everyone else sees only the branches assigned to them.
ALL_BRANCH_ROLES = {Role.OWNER, Role.MANAGER}

ROLES: dict[str, dict] = {
    Role.OWNER: {
        "label": Role.OWNER.label,
        "description": "ทำได้ทุกอย่าง รวมถึงจัดการพนักงาน",
        "permissions": set(PERMISSIONS),
    },
    Role.MANAGER: {
        "label": Role.MANAGER.label,
        "description": "ทำได้ทุกอย่างยกเว้นจัดการพนักงาน",
        "permissions": set(PERMISSIONS) - {Perm.STAFF_MANAGE},
    },
    Role.SALES: {
        "label": Role.SALES.label,
        "description": "รับออเดอร์ แจ้งค่าส่ง ตรวจสลิป และจัดส่ง ดูสินค้าได้แต่แก้ไม่ได้",
        "permissions": {Perm.ORDERS_VIEW, Perm.ORDERS_CREATE, Perm.ORDERS_QUOTE, Perm.ORDERS_FULFIL, Perm.ORDERS_CANCEL, Perm.PAYMENTS_REVIEW,
                        Perm.CATALOG_VIEW, Perm.COUPONS_VIEW, Perm.INVENTORY_VIEW, Perm.CAMPAIGNS_EDIT, Perm.CAMPAIGNS_PUBLISH},
    },
    Role.WAREHOUSE: {
        "label": Role.WAREHOUSE.label,
        "description": "จัดเตรียมและส่งสินค้า จัดการสต็อกและใบส่งของ มองไม่เห็นเงินและสลิป",
        "permissions": {Perm.ORDERS_VIEW, Perm.ORDERS_FULFIL, Perm.CATALOG_VIEW, Perm.INVENTORY_VIEW, Perm.INVENTORY_ADJUST,
                        Perm.INVENTORY_TRANSFER, Perm.INVENTORY_RECEIVE_RETURN},
    },
    Role.BRANCH_MANAGER: {
        "label": Role.BRANCH_MANAGER.label,
        "description": "ดูแลสาขาที่ได้รับมอบหมาย จัดส่งและรับสินค้าเข้าสาขา มองไม่เห็นเงินและสลิป",
        "permissions": {Perm.ORDERS_VIEW, Perm.ORDERS_FULFIL, Perm.CATALOG_VIEW, Perm.INVENTORY_VIEW, Perm.INVENTORY_ADJUST,
                        Perm.INVENTORY_RECEIVE_TRANSFER},
    },
    Role.CONTENT: {
        "label": Role.CONTENT.label,
        "description": "เพิ่มและแก้ไขสินค้า รูปภาพ หมวดหมู่ แต่แก้ราคาและทำโปรโมชันไม่ได้",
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
        raise HttpError(403, msg.FORBIDDEN)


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
            raise HttpError(403, msg.MUST_CHANGE_PASSWORD)
        if self.perm is not None and self.perm not in permissions_of(user):
            raise HttpError(403, msg.FORBIDDEN)           # 403: logged in but not allowed
        return user


def requires(perm: str | None) -> PermissionAuth:
    return PermissionAuth(perm)


# For the account endpoints (me, logout, change password): any active staff member, even before changing a temporary password.
account_auth = PermissionAuth(None, allow_password_change_pending=True)
