"""Writes the enums the front ends compare with, as TypeScript. Part of `pnpm gen:api`."""
from pathlib import Path

from django.core.management.base import BaseCommand

from maehai.core.enums import Audit, Perm, Role
from maehai.inventory.models import (
    Branch,
    Document,
    MaterialMovement,
    Source,
    StockMovement,
    WasteKind,
)
from maehai.orders.models import OrderChannel, OrderEventKind, OrderStatus
from maehai.payments.models import PaymentStatus, Refund
from maehai.shipping.models import ShippingMethod

ENUMS = {
    "Role": Role, "Perm": Perm, "AuditAction": Audit,
    "OrderStatus": OrderStatus, "OrderChannel": OrderChannel, "OrderEventKind": OrderEventKind,
    "PaymentStatus": PaymentStatus, "RefundMethod": Refund.Method, "ShippingKind": ShippingMethod.Kind,
    "BranchKind": Branch.Kind, "DocKind": Document.Kind, "DocStatus": Document.Status, "SourceKind": Source.Kind,
    "WasteKind": WasteKind, "StockReason": StockMovement.Reason, "MaterialReason": MaterialMovement.Reason,
}


class Command(BaseCommand):
    help = "Write the shared enums as TypeScript"

    def add_arguments(self, parser):
        parser.add_argument("--output", required=True)

    def handle(self, *args, output, **opts):
        out = ["// Written by `pnpm gen:api` from the API's own enums (export_enums.py). Do not edit."]
        for name, enum in ENUMS.items():
            out += ["", f"export const {name} = {{", *(f'  {m.name}: "{m.value}",' for m in enum), "} as const;",
                    f"export type {name} = (typeof {name})[keyof typeof {name}];"]
        Path(output).write_text("\n".join(out) + "\n", encoding="utf-8")
