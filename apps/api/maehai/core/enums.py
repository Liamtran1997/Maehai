"""Names that several apps share. A typo in one of these fails at import instead of quietly never matching.

Enums that belong to one model stay beside that model (OrderStatus, Document.Kind, WasteKind…).
The front ends get the same names from `pnpm gen:api`, see core/management/commands/export_enums.py.
"""
from enum import StrEnum

from django.db import models


class Role(models.TextChoices):
    """What a member of staff is. What each role may do: permissions.ROLES."""

    OWNER = "owner", "Owner"
    MANAGER = "manager", "Manager"
    BRANCH_MANAGER = "branch_manager", "Branch manager"
    SALES = "sales", "Sales staff"
    WAREHOUSE = "warehouse", "Warehouse staff"
    CONTENT = "content", "Product staff"


class Perm(StrEnum):
    """One thing a person may be allowed to do. Described for staff in permissions.PERMISSIONS."""

    REPORTS_VIEW = "reports.view"
    REPORTS_BRANCH = "reports.branch"
    ORDERS_VIEW = "orders.view"
    ORDERS_CREATE = "orders.create"
    ORDERS_QUOTE = "orders.quote"
    ORDERS_FULFIL = "orders.fulfil"
    ORDERS_CANCEL = "orders.cancel"
    ORDERS_CANCEL_PAID = "orders.cancel_paid"
    PAYMENTS_REVIEW = "payments.review"
    PAYMENTS_ACCOUNTS = "payments.accounts"
    CATALOG_VIEW = "catalog.view"
    COUPONS_VIEW = "coupons.view"
    CATALOG_EDIT = "catalog.edit"
    PRICING_MANAGE = "pricing.manage"
    INVENTORY_VIEW = "inventory.view"
    INVENTORY_ADJUST = "inventory.adjust"
    INVENTORY_RECEIVE = "inventory.receive"
    INVENTORY_TRANSFER = "inventory.transfer"
    INVENTORY_RECEIVE_TRANSFER = "inventory.receive_transfer"
    INVENTORY_RECEIVE_RETURN = "inventory.receive_return"
    INVENTORY_APPROVE = "inventory.approve"
    STAFF_MANAGE = "staff.manage"
    CUSTOMERS_VIEW = "customers.view"
    CLOSED_DAYS = "shop.closed_days"
    SYSTEM_HEALTH = "system.health"
    CAMPAIGNS_EDIT = "campaigns.edit"
    CAMPAIGNS_PUBLISH = "campaigns.publish"


class Audit(StrEnum):
    """What the activity log can record."""

    CAMPAIGN_CREATE = "campaign.create"
    CAMPAIGN_DELETE = "campaign.delete"
    CAMPAIGN_DUPLICATE = "campaign.duplicate"
    CAMPAIGN_END = "campaign.end"
    CAMPAIGN_HERO = "campaign.hero"
    CAMPAIGN_HERO_POSTER = "campaign.hero_poster"
    CAMPAIGN_HERO_VIDEO = "campaign.hero_video"
    CAMPAIGN_HERO_VIDEO_MOBILE = "campaign.hero_video_mobile"
    CAMPAIGN_PUBLISH = "campaign.publish"
    CAMPAIGN_UPDATE = "campaign.update"
    COUPON_CREATE = "coupon.create"
    COUPON_DELETE = "coupon.delete"
    COUPON_END = "coupon.end"
    COUPON_UPDATE = "coupon.update"
    INVENTORY_COUNT_APPROVE = "inventory.count_approve"
    INVENTORY_COUNT_REJECT = "inventory.count_reject"
    INVENTORY_DAY_CLOSE = "inventory.day_close"
    INVENTORY_IMPORT = "inventory.import"
    INVENTORY_LEVEL_SETTINGS = "inventory.level_settings"
    INVENTORY_LINE_GROUP = "inventory.line_group"
    INVENTORY_MATERIAL_CREATE = "inventory.material_create"
    INVENTORY_SUBSTITUTE_RECEIVE = "inventory.substitute_receive"
    INVENTORY_TRACK = "inventory.track"
    INVENTORY_WASTE_OVER_LIMIT = "inventory.waste_over_limit"
    ORDER_CANCEL_PAID = "order.cancel_paid"
    ORDER_REFUND = "order.refund"
    PASSWORD_CHANGE = "password.change"
    PAYMENT_ACCOUNT_ADD = "payment.account_add"
    PAYMENT_ACCOUNT_BLOCK = "payment.account_block"
    PAYMENT_ACCOUNT_CLOSE = "payment.account_close"
    PAYMENT_ACCOUNT_SWITCH = "payment.account_switch"
    PAYMENT_CONFIRM = "payment.confirm"
    PAYMENT_METHOD_SWITCH = "payment.method_switch"
    PAYMENT_REJECT = "payment.reject"
    PRICE_CHANGE = "price.change"
    PRODUCT_CREATE = "product.create"
    PROMOTION_CREATE = "promotion.create"
    PROMOTION_DELETE = "promotion.delete"
    PROMOTION_END = "promotion.end"
    PROMOTION_UPDATE = "promotion.update"
    MESSAGE_DISMISS = "message.dismiss"
    MESSAGE_RETRY = "message.retry"
    SHOP_CLOSE_DAYS = "shop.close_days"
    SHOP_OPEN_DAY = "shop.open_day"
    STAFF_CREATE = "staff.create"
    STAFF_RESET_PASSWORD = "staff.reset_password"
    STAFF_UPDATE = "staff.update"
    TWO_STEP_OFF = "two_step.off"
    TWO_STEP_ON = "two_step.on"
    TWO_STEP_RESET = "two_step.reset"


class RunState(StrEnum):
    """Where a promotion or coupon is in its life."""

    OFF = "off"
    SCHEDULED = "scheduled"
    RUNNING = "running"
    ENDED = "ended"
    EXHAUSTED = "exhausted"       # coupons only: every use is taken


class CampaignStatus(StrEnum):
    """Worked out from the campaign's times, never stored."""

    DRAFT = "draft"
    SCHEDULED = "scheduled"
    LIVE = "live"
    ENDED = "ended"


class ReportPeriod(StrEnum):
    """The days the overview looks at. Turned into dates by reports/windows.py."""

    TODAY = "today"
    YESTERDAY = "yesterday"
    LAST_7_DAYS = "last_7_days"
    LAST_30_DAYS = "last_30_days"
    THIS_MONTH = "this_month"
    LAST_MONTH = "last_month"
    CUSTOM = "custom"


class ReportCompare(StrEnum):
    """What the overview compares those days with."""

    PREVIOUS_PERIOD = "previous_period"
    PREVIOUS_MONTH = "previous_month"
    PREVIOUS_YEAR = "previous_year"
    CUSTOM = "custom"
    NONE = "none"


class ChartUnit(StrEnum):
    """What one point of the sales chart covers."""

    HOUR = "hour"
    DAY = "day"
    WEEK = "week"


class CustomerSort(StrEnum):
    RECENT = "recent"
    SPENT = "spent"
    ORDERS = "orders"


class LedgerKind(StrEnum):
    """A line of the file for the bookkeeper."""

    RECEIVED = "received"
    REFUNDED = "refunded"
