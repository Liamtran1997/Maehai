import type { OrderStatus } from "@maehai/ui";
import { t } from "../i18n";

/** API order status -> pill. "Waiting for quote" and "waiting for payment" both show as waiting. */
export const PILL: Record<string, OrderStatus> = {
  pending_quote: "waiting", waiting_payment: "waiting", paid: "paid", packing: "packing", shipped: "shipped", done: "done", cancelled: "cancelled",
};

/** What the pill says. "Waiting" covers both the fee and the payment, as on the customer's page. */
export const PILL_LABEL: Record<OrderStatus, string> = {
  waiting: t("รอชำระเงิน"), paid: t("ชำระแล้ว"), packing: t("กำลังจัดเตรียม"), shipped: t("จัดส่งแล้ว"), done: t("สำเร็จ"), cancelled: t("ยกเลิก##status"),
};

export const STATUS_TABS = [
  { key: "", label: t("ทั้งหมด") },
  { key: "pending_quote", label: t("รอแจ้งค่าส่ง") },
  { key: "waiting_payment", label: t("รอชำระเงิน") },
  { key: "paid", label: t("ชำระแล้ว") },
  { key: "packing", label: t("กำลังจัดเตรียม") },
  { key: "shipped", label: t("จัดส่งแล้ว") },
  { key: "done", label: t("สำเร็จ") },
  { key: "cancelled", label: t("ยกเลิก##status") },
] as const;

/** Staff-driven next steps. Money states move through the fee form and payment confirmation instead. */
export const NEXT_STATUS: Record<string, { to: string; label: string; askTracking?: boolean }[]> = {
  paid: [{ to: "packing", label: t("เริ่มจัดเตรียม") }],
  packing: [{ to: "shipped", label: t("ฝากขนส่งแล้ว"), askTracking: true }, { to: "done", label: t("ลูกค้ารับของแล้ว") }],
  shipped: [{ to: "done", label: t("ลูกค้ารับของแล้ว") }],
};

export const CAN_CANCEL = new Set(["pending_quote", "waiting_payment", "paid", "packing"]);
