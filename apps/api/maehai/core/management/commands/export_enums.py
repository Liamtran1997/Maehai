"""Writes the enums the front ends compare with, as TypeScript. Part of `pnpm gen:api`."""
from importlib import import_module
from pathlib import Path

from django.core.management.base import BaseCommand

from maehai.catalog.models import Promotion
from maehai.cms.models import Campaign
from maehai.core.enums import (
    Audit,
    CampaignStatus,
    ChartUnit,
    CustomerSort,
    LedgerKind,
    Perm,
    ReportCompare,
    ReportPeriod,
    Role,
    RunState,
)
from maehai.core.errors import Message
from maehai.coupons.models import Coupon
from maehai.inventory.models import (
    Branch,
    Document,
    Material,
    MaterialMovement,
    Source,
    StockMovement,
    StockNote,
    WasteKind,
)
from maehai.orders.models import OrderChannel, OrderEventKind, OrderStatus
from maehai.payments.gateways.base import GatewayFailure
from maehai.payments.models import (
    PaymentMethod,
    PaymentStatus,
    ReceivingAccount,
    Refund,
    RefundReason,
)
from maehai.payments.promptpay import PromptPayIdType
from maehai.shipping.models import ShippingMethod

ENUMS = {
    "DiscountKind": Coupon.Kind, "PromotionScope": Promotion.Scope, "RunState": RunState, "CampaignStatus": CampaignStatus, "CampaignTheme": Campaign.Theme,
    "Role": Role, "Perm": Perm, "AuditAction": Audit, "ReportPeriod": ReportPeriod, "ReportCompare": ReportCompare, "ChartUnit": ChartUnit, "CustomerSort": CustomerSort, "LedgerKind": LedgerKind,
    "OrderStatus": OrderStatus, "OrderChannel": OrderChannel, "OrderEventKind": OrderEventKind,
    "PaymentStatus": PaymentStatus, "PaymentMethod": PaymentMethod, "GatewayFailure": GatewayFailure, "RefundMethod": Refund.Method, "RefundReason": RefundReason, "AccountStatus": ReceivingAccount.Status, "PromptPayIdType": PromptPayIdType, "ShippingKind": ShippingMethod.Kind,
    "BranchKind": Branch.Kind, "DocKind": Document.Kind, "DocStatus": Document.Status, "SourceKind": Source.Kind,
    "MaterialKind": Material.Kind, "WasteKind": WasteKind, "StockNote": StockNote, "StockReason": StockMovement.Reason, "MaterialReason": MaterialMovement.Reason,
}


def message_codes() -> list[str]:
    return [m.code for path in sorted(Path("maehai").glob("*/messages.py"))
            for m in vars(import_module(f"maehai.{path.parent.name}.messages")).values() if isinstance(m, Message)]


class Command(BaseCommand):
    help = "Write the shared enums as TypeScript"

    def add_arguments(self, parser):
        parser.add_argument("--output", required=True)

    def handle(self, *args, output, **opts):
        out = ["// Written by `pnpm gen:api` from the API's own enums (export_enums.py). Do not edit."]
        for name, enum in ENUMS.items():
            out += ["", f"export const {name} = {{", *(f'  {m.name}: "{m.value}",' for m in enum), "} as const;",
                    f"export type {name} = (typeof {name})[keyof typeof {name}];"]
        out += ["", "/** Every code an error or notice can carry. The wording is in text/messages.ts. */", "export type MessageCode ="]
        out += [f'  | "{code}"' for code in message_codes()]
        out[-1] += ";"
        Path(output).write_text("\n".join(out) + "\n", encoding="utf-8")
