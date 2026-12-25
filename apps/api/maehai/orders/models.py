import secrets
from enum import StrEnum

from django.db import models
from django.db.models import Q

from maehai.catalog.models import ProductVariant
from maehai.core.numbering import document_number
from maehai.shipping.models import ShippingMethod


class OrderStatus(models.TextChoices):
    PENDING_QUOTE = "pending_quote", "Waiting for the shop to confirm the delivery fee"
    WAITING_PAYMENT = "waiting_payment", "Waiting for payment"
    PAID = "paid", "Paid"
    PACKING = "packing", "Being prepared"
    READY = "ready", "Ready for pickup"            # only orders the customer collects
    SHIPPED = "shipped", "Shipped"
    DONE = "done", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class OrderChannel(models.TextChoices):
    """How the order reached the shop. Everything except ONLINE was typed in by staff for the customer."""

    ONLINE = "online", "Online"
    LINE = "line", "LINE"
    PHONE = "phone", "Phone"


# Nothing has left the shop yet: the branch and the date can still change.
STILL_HERE_STATUSES = (OrderStatus.PENDING_QUOTE, OrderStatus.WAITING_PAYMENT, OrderStatus.PAID, OrderStatus.PACKING, OrderStatus.READY)
# Cancelling one of these means the shop owes money back.
PAID_STILL_HERE_STATUSES = (OrderStatus.PAID, OrderStatus.PACKING, OrderStatus.READY)
# The money is in and the order was not cancelled since. Reports and campaign results count these.
MONEY_IN_STATUSES = (*PAID_STILL_HERE_STATUSES, OrderStatus.SHIPPED, OrderStatus.DONE)


class OrderEventKind(StrEnum):
    """What the order's history can record."""

    CREATED = "created"
    TERMS = "terms"
    FEE_QUOTED = "fee_quoted"
    SLIP_SUBMITTED = "slip_submitted"
    PAYMENT_REJECTED = "payment_rejected"
    PAYMENT_SHORT = "payment_short"
    PAYMENT_SURPLUS = "payment_surplus"
    STATUS = "status"
    BRANCH = "branch"
    DATE = "date"
    REFUNDED = "refunded"


# Allowed moves. Money states (PENDING_QUOTE, WAITING_PAYMENT -> PAID) are driven by quoting and payment confirmation.
TRANSITIONS: dict[str, set[str]] = {
    OrderStatus.PENDING_QUOTE: {OrderStatus.WAITING_PAYMENT, OrderStatus.CANCELLED},
    OrderStatus.WAITING_PAYMENT: {OrderStatus.PAID, OrderStatus.CANCELLED},
    OrderStatus.PAID: {OrderStatus.PACKING, OrderStatus.CANCELLED},
    OrderStatus.PACKING: {OrderStatus.READY, OrderStatus.SHIPPED, OrderStatus.DONE, OrderStatus.CANCELLED},
    OrderStatus.READY: {OrderStatus.DONE, OrderStatus.CANCELLED},
    OrderStatus.SHIPPED: {OrderStatus.DONE},
    OrderStatus.DONE: set(),
    OrderStatus.CANCELLED: set(),
}


def new_token() -> str:
    return secrets.token_urlsafe(18)


def new_link_code() -> str:
    """Short code the customer sends to the LINE OA to connect their LINE account to this order."""
    return "".join(secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(8))


class Order(models.Model):
    number = models.CharField(max_length=20, unique=True, blank=True)
    public_token = models.CharField(max_length=40, unique=True, default=new_token, editable=False)
    status = models.CharField(max_length=20, choices=OrderStatus.choices, default=OrderStatus.PENDING_QUOTE)

    customer_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=10, help_text="Digits only, Thai mobile or landline")
    line_user_id = models.CharField(max_length=64, blank=True)
    line_link_code = models.CharField(max_length=8, default=new_link_code, editable=False)

    shipping_method = models.ForeignKey(ShippingMethod, on_delete=models.PROTECT)
    fulfillment_branch = models.ForeignKey("inventory.Branch", null=True, blank=True, on_delete=models.PROTECT, related_name="+", help_text="Branch whose stock fills this order")
    requested_date = models.DateField()
    address_line = models.CharField(max_length=300, blank=True)
    subdistrict = models.CharField(max_length=80, blank=True)
    district = models.CharField(max_length=80, blank=True)
    province = models.CharField(max_length=80, blank=True)
    postal_code = models.CharField(max_length=5, blank=True)
    address_unlisted = models.BooleanField(default=False, help_text="Typed by hand, and not on the list of places (shipping/areas.py)")
    note = models.CharField(max_length=300, blank=True)

    # Money, integer satang. total = subtotal - coupon_discount + shipping_fee. VAT is the portion already inside total (0 if not VAT registered).
    subtotal_satang = models.PositiveIntegerField(help_text="Goods total after per-product promotions, before any coupon")
    coupon_code = models.CharField(max_length=24, blank=True)
    coupon_discount_satang = models.PositiveIntegerField(default=0)
    shipping_waived = models.BooleanField(default=False, help_text="A free-shipping coupon covers the delivery fee")
    terms_accepted_at = models.DateTimeField(null=True, blank=True, help_text="When the customer agreed to the privacy notice and terms")
    shipping_fee_satang = models.PositiveIntegerField(null=True, blank=True, help_text="null = not quoted yet")
    vat_satang = models.PositiveIntegerField(default=0)
    tracking_ref = models.CharField("Tracking or consignment number", max_length=60, blank=True)
    channel = models.CharField(max_length=10, choices=OrderChannel.choices, default=OrderChannel.ONLINE)
    created_by = models.CharField(max_length=80, blank=True, help_text="Staff member who placed it for the customer. Empty = the customer did")
    traffic_source = models.CharField(max_length=40, blank=True, help_text="Where the visitor came from: a group like facebook or an utm_source, never a URL")
    visitor_ref = models.CharField(max_length=32, blank=True, help_text="Random id from the visitor's browser, only when they agreed to measurement")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    forgotten_at = models.DateTimeField(null=True, blank=True, help_text="When the customer's personal data was removed (privacy.py)")

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.CheckConstraint(condition=Q(subtotal_satang__gt=0), name="order_subtotal_positive"),
        ]
        indexes = [models.Index(fields=["status", "-id"]), models.Index(fields=["phone"])]

    @property
    def goods_total_satang(self) -> int:
        """What the customer pays for the goods: subtotal minus the coupon."""
        return self.subtotal_satang - self.coupon_discount_satang

    @property
    def total_satang(self) -> int | None:
        return None if self.shipping_fee_satang is None else self.goods_total_satang + self.shipping_fee_satang

    @property
    def needs_terms(self) -> bool:
        """Placed by staff: nobody agrees for the customer, so they must do it on the order page before paying."""
        return bool(self.created_by) and self.terms_accepted_at is None

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.number:
            self.number = document_number("MH", self.created_at, self.pk)
            super().save(update_fields=["number"])

    def __str__(self) -> str:
        return self.number


class OrderItem(models.Model):
    """Snapshot of what was sold. Names and prices are copied so later catalog edits never change old orders."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(ProductVariant, on_delete=models.PROTECT, related_name="+")
    product_name = models.CharField(max_length=150)
    variant_label = models.CharField(max_length=60)
    sku = models.CharField(max_length=40)
    unit_price_satang = models.PositiveIntegerField(help_text="What the customer paid per unit, after any promotion")
    list_price_satang = models.PositiveIntegerField(null=True, blank=True, help_text="Catalog price before promotion")
    promotion_name = models.CharField(max_length=100, blank=True)
    promotion = models.ForeignKey("catalog.Promotion", null=True, blank=True, on_delete=models.SET_NULL, related_name="order_items", help_text="The promotion that priced this line (for reports)")
    quantity = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(quantity__gt=0), name="item_quantity_positive")]

    @property
    def line_total_satang(self) -> int:
        return self.unit_price_satang * self.quantity

    @property
    def line_discount_satang(self) -> int:
        return ((self.list_price_satang or self.unit_price_satang) - self.unit_price_satang) * self.quantity


class OrderEvent(models.Model):
    """Audit trail: who changed what, when."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    created_at = models.DateTimeField(auto_now_add=True)
    actor = models.CharField(max_length=80, default="customer")
    kind = models.CharField(max_length=30)
    detail = models.CharField(max_length=300, blank=True, help_text="Free text staff typed. Older events may hold a whole Thai sentence")
    data = models.JSONField(default=dict, blank=True, help_text="The facts, for the front ends to put into words")

    class Meta:
        ordering = ["id"]
