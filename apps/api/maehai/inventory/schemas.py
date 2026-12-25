"""Request and response shapes of the warehouse API."""
from datetime import date
from decimal import Decimal

from ninja import Field, Schema

from maehai.core.schemas import Notice

from .services import IMPORT_MAX_CHARS


class StockBranchOut(Schema):
    code: str
    name: str
    kind: str


class LevelOut(Schema):
    branch: str
    on_hand: int
    reserved: int
    available: int
    online_quota: int | None = None
    online_sold_today: int = 0
    online_available: int = 0
    low_stock_threshold: int | None = None
    low_stock_line: int = 0


class StockRowOut(Schema):
    sku: str
    product_name: str
    variant_label: str
    track_stock: bool
    levels: list[LevelOut]
    shelf_life_days: int | None = None     # set: a receipt asks for the expiry date
    is_hidden: bool = False         # taken off sale, listed until the last unit is gone
    in_transit: int = 0             # sent on transfer slips that the receiving branch has not confirmed yet


class LotOut(Schema):
    branch: str
    sku: str
    product_name: str
    variant_label: str
    expires_on: date
    quantity: int
    can_write_off: int              # not promised to an order
    expired: bool


class AdjustIn(Schema):
    branch: str
    sku: str
    reason: str = "waste"           # the only one left: corrections go through a count
    waste_kind: str = ""            # expired | damaged | sample | internal | other (then a note is needed)
    quantity: int = Field(ge=0, le=1_000_000)
    note: str = Field(default="", max_length=200)


class PlaceSettingsOut(Schema):
    code: str
    name: str
    kind: str
    line_group_id: str


class LineGroupIn(Schema):
    line_group_id: str = Field(default="", max_length=64, pattern=r"^[A-Za-z0-9]*$")


class TrackIn(Schema):
    track: bool


class LevelSettingsIn(Schema):
    branch: str
    sku: str
    online_quota: int | None = Field(default=None, ge=0, le=1_000_000)
    low_stock_threshold: int | None = Field(default=None, ge=0, le=1_000_000)


class SoldOutIn(Schema):
    branch: str
    sku: str
    note: str = Field(default="", max_length=200)


class ImportIn(Schema):
    csv: str = Field(max_length=IMPORT_MAX_CHARS)


class ImportRowOut(Schema):
    line: int
    sku: str
    branch_code: str
    tracking: str
    product_name: str
    variant_label: str
    on_hand: int | None
    online_quota: int | None
    low_stock_threshold: int | None
    current_on_hand: int
    delta: int | None
    errors: list[Notice]


class ImportPreviewOut(Schema):
    rows: list[ImportRowOut]
    total: int
    error_count: int
    ok_count: int


class ImportResultOut(Schema):
    rows: int
    changed: int


class TemplateOut(Schema):
    filename: str
    csv: str


class MovementOut(Schema):
    created_at: str
    branch: str
    sku: str
    product_name: str
    variant_label: str
    delta: int
    on_hand_after: int
    reason: str
    waste_kind: str = ""
    note: str
    order_number: str | None
    document_number: str | None
    actor: str


class MaterialIn(Schema):
    code: str = Field(min_length=2, max_length=60, pattern=r"^[a-z0-9][a-z0-9-]*$")
    name: str = Field(min_length=1, max_length=120)
    kind: str                       # material | supply | other
    unit: str = Field(min_length=1, max_length=20)
    low_stock_threshold: Decimal | None = None
    note: str = Field(default="", max_length=200)


class MaterialUpdate(Schema):
    name: str = Field(min_length=1, max_length=120)
    kind: str
    low_stock_threshold: Decimal | None = None
    note: str = Field(default="", max_length=200)
    is_active: bool = True


class MaterialOut(Schema):
    code: str
    name: str
    kind: str
    unit: str
    low_stock_threshold: str | None
    note: str
    is_active: bool
    in_use: bool


class MaterialAdjustIn(Schema):
    branch: str
    material_code: str
    reason: str                     # waste (with a waste_kind) | consume (with a note)
    waste_kind: str = ""
    quantity: Decimal
    note: str = Field(default="", max_length=200)


class MaterialLevelOut(Schema):
    branch: str
    on_hand: str
    low: bool


class MaterialStockOut(Schema):
    code: str
    name: str
    kind: str
    unit: str
    low_stock_threshold: str | None
    levels: list[MaterialLevelOut]


class SourceIn(Schema):
    name: str = Field(min_length=1, max_length=100)
    kind: str
    phone: str = Field(default="", max_length=30)
    note: str = Field(default="", max_length=200)
    is_active: bool = True


class SourceOut(Schema):
    id: int
    name: str
    kind: str
    phone: str
    note: str
    is_active: bool


class LineIn(Schema):
    sku: str | None = None
    material_code: str | None = None
    quantity: Decimal
    unit_cost_satang: int | None = Field(default=None, ge=0)
    expires_on: date | None = None      # receipts only


class ReceiptIn(Schema):
    source_id: int
    supplier_ref: str = Field(default="", max_length=60)
    note: str = Field(default="", max_length=500)
    lines: list[LineIn]


class TransferIn(Schema):
    to_branch: str
    vehicle: str = Field(min_length=1, max_length=100)
    carrier: str = Field(default="", max_length=100)
    note: str = Field(default="", max_length=500)
    lines: list[LineIn]


class CancelIn(Schema):
    reason: str = Field(min_length=1, max_length=300)


class ReceiveLineIn(Schema):
    line_id: int
    received: Decimal
    reason: str = ""                # damaged | wrong | other | missing (only when something is short)
    note: str = Field(default="", max_length=300)


class ReceiveTransferIn(Schema):
    lines: list[ReceiveLineIn]
    substitute_reason: str = Field(default="", max_length=300)


class StoreReturnIn(Schema):
    branch: str
    note: str = Field(default="", max_length=500)
    lines: list[LineIn]


class ReturnLineIn(Schema):
    line_id: int
    restock: Decimal = Decimal(0)
    discard: Decimal = Decimal(0)


class ReceiveReturnIn(Schema):
    lines: list[ReturnLineIn]
    substitute_reason: str = Field(default="", max_length=300)      # the owner taking in a return they made


class CountEntryIn(Schema):
    line_id: int
    counted: str = Field(max_length=20)


class RecordCountsIn(Schema):
    lines: list[CountEntryIn]


class CountStartIn(Schema):
    branch: str
    skus: list[str] = Field(default=[], max_length=500)             # both empty = count everything
    material_codes: list[str] = Field(default=[], max_length=500)
    note: str = Field(default="", max_length=500)


class ReasonIn(Schema):
    reason: str = Field(min_length=1, max_length=300)


class SalesLineIn(Schema):
    sku: str
    sold: int = Field(ge=0, le=1_000_000)


class DayCloseIn(Schema):
    branch: str
    lines: list[SalesLineIn]


class DocLineOut(Schema):
    id: int
    item_kind: str
    sku: str | None
    material_code: str | None
    name: str
    unit: str
    sent: str
    received: str | None
    refused: str
    missing: str
    restocked: str
    discarded: str
    refuse_reason: str
    refuse_note: str
    unit_cost_satang: int | None
    expires_on: date | None = None
    expected: str | None = None
    counted: str | None = None
    variance: str | None = None


class DocOut(Schema):
    number: str
    kind: str
    status: str
    from_branch: str | None
    from_branch_name: str | None      # staff of one branch cannot look the other one up
    to_branch: str | None
    to_branch_name: str | None
    source: str | None
    origin: str | None
    supplier_ref: str
    vehicle: str
    carrier: str
    note: str
    cancel_reason: str
    review_note: str
    created_by: str
    created_at: str
    sent_at: str | None
    closed_by: str
    closed_at: str | None
    substitute_reason: str
    line_count: int
    overdue: bool


class DocDetailOut(DocOut):
    lines: list[DocLineOut]


class ReconcileRowOut(Schema):
    kind: str
    id: int
    name: str
    unit: str
    opening: str
    flows: dict[str, str]
    closing: str
    on_hand: str
    balanced: bool
    in_transit_out: str
    in_transit_in: str
    lost: str
    discarded: str
    refused: str


class ReconcileOut(Schema):
    branch: str
    date_from: str
    date_to: str
    rows: list[ReconcileRowOut]
    unbalanced: int
