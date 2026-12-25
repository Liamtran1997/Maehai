from datetime import date, datetime

from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Query, Router, Schema
from pydantic import Field

from maehai.core import health
from maehai.core.auth import requires
from maehai.core.enums import ChartUnit, LedgerKind, Perm, ReportCompare, ReportPeriod
from maehai.core.i18n import localized
from maehai.core.permissions import has, visible_branch_ids
from maehai.core.schemas import DiscountOut, Notice
from maehai.inventory.access import check_branch
from maehai.inventory.models import Branch

from . import ledger as money
from . import overview as sales
from . import services, windows

router = Router(tags=["admin-reports"])


class WindowOut(Schema):
    first: date
    last: date
    days: int
    until: datetime | None        # not over yet: counted up to this moment


class Figures(Schema):
    revenue_satang: int           # goods and delivery
    goods_satang: int
    shipping_satang: int
    paid_orders: int
    avg_order_satang: int
    new_customers: int
    returning_customers: int
    discount_satang: int          # promotions and coupons together
    promotion_discount_satang: int
    coupon_discount_satang: int
    free_shipping_orders: int
    orders_created: int
    cancelled_unpaid_orders: int
    cancelled_paid_orders: int
    cancelled_paid_satang: int
    waste_satang: int
    waste_units_without_value: int
    counter_units: int


class PointOut(Schema):
    first: date
    last: date
    hour: int | None
    revenue_satang: int


class ChartOut(Schema):
    unit: ChartUnit
    current: list[PointOut]
    previous: list[PointOut] | None


class Share(Schema):
    revenue_satang: int
    orders: int
    fee_satang: int = 0           # what the payment service kept


class SplitOut(Schema):
    key: str
    name: str | None              # None: the key is an enum value
    current: Share
    previous: Share | None


class BranchShare(Schema):
    revenue_satang: int
    orders: int
    pickup_satang: int            # of the revenue, what customers collected at the branch


class BranchSales(Schema):
    code: str | None              # None: orders without a branch
    name: str | None
    is_central: bool
    current: BranchShare
    previous: BranchShare | None


class Sold(Schema):
    quantity: int
    goods_satang: int             # before coupons


class ProductSales(Schema):
    id: int
    name: str
    current: Sold
    previous: Sold | None


class ProductsOut(Schema):
    best: list[ProductSales]
    up: list[ProductSales]
    down: list[ProductSales]


class RefundsDue(Schema):
    orders: int
    amount_satang: int


class BranchChoice(Schema):
    code: str
    name: str
    is_central: bool


class OverviewOut(Schema):
    period: WindowOut
    compared_with: WindowOut | None
    compare_has_data: bool
    overlaps: bool
    first_sale_at: datetime | None
    all_branches: bool            # False: this person only ever sees `branches`
    branches: list[BranchChoice]
    current: Figures
    previous: Figures | None
    chart: ChartOut
    by_branch: list[BranchSales]
    products: ProductsOut
    by_channel: list[SplitOut]
    by_shipping: list[SplitOut]
    by_payment: list[SplitOut]
    refunds_due: RefundsDue


class AccountChange(Schema):
    account: str
    at: datetime
    by: str


class Arrival(Schema):
    """The latest of its kind. A higher id than last time means something came in."""
    id: int
    order: str


class Todo(Schema):
    slips_to_check: int
    pending_quote: int
    waiting_payment: int
    to_pack: int
    ready: int = 0                # waiting for the customer to collect
    newest_order: Arrival | None = None        # placed by a customer, for those who see orders
    newest_slip: Arrival | None = None         # for those who check slips
    low_stock: int = 0
    slips_to_receive: int = 0
    expiring: int = 0             # lots past their date or nearly
    test_mode: bool = False
    problems: list[Notice] = []                # what stopped in the background, for those who may see it
    account_change: AccountChange | None = None   # for a day after the bank account was replaced


class OverviewQuery(Schema):
    period: ReportPeriod = ReportPeriod.LAST_7_DAYS
    date_from: date | None = None
    date_to: date | None = None
    compare: ReportCompare = ReportCompare.PREVIOUS_PERIOD
    compare_from: date | None = None
    compare_to: date | None = None
    branch: str | None = None


@router.get("/overview", response=OverviewOut, auth=requires(Perm.REPORTS_BRANCH))
def overview(request, params: Query[OverviewQuery]):
    """Sales figures of the branches this person may see, or of one of them, next to those of other days."""
    now = timezone.now()
    visible = visible_branch_ids(request.user)
    branches = visible
    if params.branch:
        branch = get_object_or_404(Branch, code=params.branch)        # a closed branch still has a past
        check_branch(request, branch)
        branches = {branch.id}
    w = windows.current(params.period, params.date_from, params.date_to, now=now)
    before = windows.compared(w, params.compare, params.compare_from, params.compare_to, now=now)
    choices = Branch.objects.all() if visible is None else Branch.objects.filter(pk__in=visible)
    return {**sales.overview(w, before, branches), "all_branches": visible is None,
            "branches": [{"code": b.code, "name": localized(b, "name"), "is_central": b.kind == Branch.Kind.CENTRAL} for b in choices]}


@router.get("/todo", response=Todo, auth=requires(None))
def todo(request):
    """Counts of things waiting for action. Visible to every staff member (no money figures), for their own branches."""
    found = health.problems() if has(request.user, Perm.SYSTEM_HEALTH) else []
    branches = visible_branch_ids(request.user)
    return {**services.todo(branches), "problems": [p.as_dict() for p in found],
            "newest_order": services.newest_order(branches) if has(request.user, Perm.ORDERS_VIEW) else None,
            "newest_slip": services.newest_slip(branches) if has(request.user, Perm.PAYMENTS_REVIEW) else None}


class LedgerRow(Schema):
    kind: LedgerKind
    at: datetime
    order: str
    order_status: str
    method: str                   # how it was paid, or how it was sent back
    channel: str
    branch: str
    amount_satang: int            # what arrived or went back, always positive
    goods_satang: int             # of what was sold: goods after discounts, and delivery
    shipping_satang: int
    vat_satang: int
    fee_satang: int
    reference: str


class LedgerQuery(Schema):
    date_from: date
    date_to: date


@router.get("/ledger", response=list[LedgerRow], auth=requires(Perm.REPORTS_VIEW))
def ledger(request, params: Query[LedgerQuery]):
    """Every amount that came in or went back, for the bookkeeper. No names or phone numbers: they are not needed for this."""
    w = windows.current(ReportPeriod.CUSTOM, params.date_from, params.date_to)
    return money.ledger(w)


class PromotionReportOut(Schema):
    id: int
    name: str
    discount: DiscountOut
    scope: str
    starts_at: datetime
    ends_at: datetime | None
    orders: int
    units: int
    revenue_satang: int
    discount_satang: int
    units_per_day: float
    units_per_day_before: float
    lift_percent: int | None


class CouponReportOut(Schema):
    id: int
    code: str
    name: str
    discount: DiscountOut
    uses: int
    cancelled: int
    orders: int
    revenue_satang: int
    discount_satang: int
    average_discount_satang: int
    free_shipping_orders: int


class CampaignsQuery(Schema):
    days: int = Field(default=7, ge=1, le=90)


class CampaignsOut(Schema):
    days: int
    promotions: list[PromotionReportOut]
    coupons: list[CouponReportOut]


@router.get("/campaigns", response=CampaignsOut, auth=requires(Perm.REPORTS_VIEW))
def campaigns(request, params: Query[CampaignsQuery]):
    return services.campaign_report(params.days)
