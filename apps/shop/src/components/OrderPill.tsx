"use client";
import { OrderStatus, PaymentStatus } from "@maehai/api-client";
import { ORDER_PILL, StatusPill } from "@maehai/ui";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import type { Order } from "../lib/client-api";

/** Money sent, slip not checked yet: "waiting for payment" would make people pay twice. */
export const isChecking = (o: Order) => o.status === OrderStatus.WAITING_PAYMENT && o.payment?.status === PaymentStatus.SLIP_SUBMITTED;

/** Not while the order still has to be paid: the button would compete with paying for this one. */
export const mayReorder = (o: Order) => o.status !== OrderStatus.PENDING_QUOTE && o.status !== OrderStatus.WAITING_PAYMENT;

export function OrderPill({ order }: { order: Order }) {
  const t = ui(useLang()).order;
  const pill = ORDER_PILL[order.status]!;
  return <StatusPill status={isChecking(order) ? "review" : pill} label={isChecking(order) ? t.checkingSlip : t.status[pill]} />;
}
