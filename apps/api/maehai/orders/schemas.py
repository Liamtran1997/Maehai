from datetime import date, datetime
from typing import Any, Literal

from ninja import Field, Schema


class ItemIn(Schema):
    sku: str
    quantity: int


class AddressIn(Schema):
    address_line: str = Field(default="", max_length=300)
    subdistrict: str = Field(default="", max_length=80)
    district: str = Field(default="", max_length=80)
    province: str = Field(default="", max_length=80)
    postal_code: str = ""
    unlisted: bool = False            # typed by hand because the list does not have it; staff look at it before quoting


class OrderIn(Schema):
    items: list[ItemIn]
    customer_name: str = Field(min_length=1, max_length=120)
    phone: str
    shipping_method: str
    requested_date: date
    address: AddressIn = AddressIn()
    note: str = Field(default="", max_length=300)
    coupon_code: str = Field(default="", max_length=24)
    expected_goods_satang: int | None = Field(default=None, ge=0)   # the goods total the customer saw; refused if it is not the real one
    accepted_terms: bool = False      # the customer ticked the privacy notice and terms
    traffic_source: str = Field(default="", max_length=40)   # see docs/specs/web-analytics.md; checked again before saving
    visitor_ref: str = Field(default="", max_length=32)


class StaffOrderIn(Schema):
    """An order staff place for a customer who wrote or called. No price fields: the server prices it like any other."""
    channel: Literal["line", "phone"]
    items: list[ItemIn]
    customer_name: str = Field(min_length=1, max_length=120)
    phone: str
    shipping_method: str
    requested_date: date
    address: AddressIn = AddressIn()
    note: str = Field(default="", max_length=300)
    coupon_code: str = Field(default="", max_length=24)


class ItemOut(Schema):
    sku: str
    slug: str                     # of the product as it is now, to order it again
    product_name: str
    variant_label: str
    unit_price_satang: int
    list_price_satang: int | None = None
    promotion_name: str = ""
    quantity: int
    line_total_satang: int


class ShippingOut(Schema):
    code: str
    name: str
    kind: str


class EventOut(Schema):
    created_at: datetime
    kind: str
    detail: str            # what staff typed: a tracking number, why a slip was refused
    data: dict[str, Any]   # the facts: amount_satang, to, branch…


class AccountLabelOut(Schema):
    """Enough to recognise an account, never its whole number."""
    bank: str
    last4: str
    account_name: str
    status: str


class QrOut(Schema):
    """An earlier QR into another account. A customer who paid it says so when sending the slip."""
    id: int
    account: AccountLabelOut
    created_at: datetime


class PaymentOut(Schema):
    id: int
    status: str
    amount_satang: int
    received_satang: int | None = None
    method: str = "promptpay"
    is_test: bool = False
    pay_url: str | None = None             # TrueMoney: where the customer agrees
    failure: str = ""                      # TrueMoney: GatewayFailure
    account: AccountLabelOut | None = None
    # staff only
    provider_ref: str = ""
    fee_satang: int | None = None
    slip_used_by: str | None = None        # this very slip already paid for that order
    earlier_slip_urls: list[str] = []
    expires_at: datetime
    qr_payload: str | None = None
    slip_url: str | None = None
    reject_reason: str = ""


class RefundOut(Schema):
    amount_satang: int
    paid_on: date
    method: str = ""
    reference: str = ""
    note: str = ""
    recorded_by: str = ""


class RefundDueOut(Schema):
    payment_id: int
    amount_satang: int
    reason: str       # RefundReason


class ConfirmIn(Schema):
    received_satang: int | None = Field(default=None, gt=0, le=1_000_000_000)   # None = exactly the amount asked for
    transaction_ref: str = Field(default="", max_length=60)


class RefundIn(Schema):
    payment_id: int | None = None          # which one, when an order has several
    amount_satang: int = Field(gt=0)
    paid_on: date
    method: Literal["transfer", "cash", "gateway", "other"]
    reference: str = Field(default="", max_length=100)
    note: str = Field(default="", max_length=200)


class BranchOut(Schema):
    code: str
    name: str


class BranchIn(Schema):
    branch: str


class ReceiptOut(Schema):
    """What a receipt says besides the order itself. Not a tax invoice."""

    seller_name: str
    seller_address: str
    seller_tax_id: str
    paid_at: datetime
    paid_satang: int
    method: str


class OrderOut(Schema):
    number: str
    token: str
    status: str
    forgotten: bool               # who the customer was has been removed (privacy.py)
    customer_name: str
    phone: str
    shipping_method: ShippingOut
    requested_date: date
    address_line: str
    subdistrict: str
    district: str
    province: str
    postal_code: str
    address_unlisted: bool = False       # typed by hand and not on the list: check it before sending anything there
    note: str
    items: list[ItemOut]
    subtotal_satang: int
    discount_satang: int = 0
    coupon_code: str = ""
    coupon_discount_satang: int = 0
    shipping_waived: bool = False
    shipping_fee_satang: int | None
    vat_satang: int
    total_satang: int | None
    tracking_ref: str
    created_at: datetime
    events: list[EventOut]
    payment: PaymentOut | None = None
    fulfillment_branch: BranchOut | None = None
    line_linked: bool = False
    line_link_url: str | None = None
    channel: str = "online"
    created_by: str = ""                 # staff only
    customer_url: str | None = None      # staff only: the page to send to the customer
    receipt: ReceiptOut | None = None     # once paid, while the order stands and the shop's details are filled in
    receipt_url: str | None = None        # staff only
    needs_terms: bool = False
    held_until: datetime | None = None   # unpaid orders: cancelled after this moment
    refund: RefundOut | None = None       # the latest
    refunds: list[RefundOut] = []
    refund_due_satang: int | None = None  # money that has to go back, all together
    refunds_due: list[RefundDueOut] = []  # staff only
    other_qrs: list[QrOut] = []
    pay_methods: list[str] = []           # the ways to pay it now, for the customer
    other_payments: list[PaymentOut] = [] # staff only: more attempts with a slip or money


class LookupIn(Schema):
    number: str
    phone: str


class TokenOut(Schema):
    number: str
    token: str


class OrderSummaryOut(Schema):
    number: str
    status: str
    customer_name: str
    phone: str
    shipping_method: ShippingOut
    requested_date: date
    total_satang: int | None
    created_at: datetime
    channel: str
    slip_to_check: bool      # the customer has paid as far as they know; the shop has not looked yet


class OrderOptionVariant(Schema):
    sku: str
    label: str
    price_satang: int
    available: int | None      # None = not counted


class OrderOptionProduct(Schema):
    name: str
    variants: list[OrderOptionVariant]


class OrderOptionMethod(Schema):
    code: str
    name: str
    kind: str
    requires_address: bool


class OrderOptionsOut(Schema):
    earliest_date: date
    closed_dates: list[date]
    methods: list[OrderOptionMethod]
    products: list[OrderOptionProduct]


class FeeIn(Schema):
    fee_satang: int = Field(ge=0, le=10_000_000)


class DateIn(Schema):
    requested_date: date


class StatusIn(Schema):
    status: str
    tracking_ref: str = ""


class RejectIn(Schema):
    reason: str = Field(min_length=1, max_length=200)
