import { OrderStatus } from "@maehai/api-client";
import type { PillStatus } from "@maehai/ui";
import { t } from "../i18n";

/** What the pill says. "Waiting" covers both the fee and the payment, as on the customer's page. */
export const PILL_LABEL: Record<PillStatus, string> = {
  waiting: t("รอชำระเงิน"), paid: t("ชำระแล้ว"), packing: t("กำลังจัดเตรียม"), shipped: t("จัดส่งแล้ว"), done: t("สำเร็จ"), cancelled: t("ยกเลิก##status"),
};

export const STATUS_TABS = [
  { key: "", label: t("ทั้งหมด") },
  { key: OrderStatus.PENDING_QUOTE, label: t("รอแจ้งค่าส่ง") },
  { key: OrderStatus.WAITING_PAYMENT, label: t("รอชำระเงิน") },
  { key: OrderStatus.PAID, label: t("ชำระแล้ว") },
  { key: OrderStatus.PACKING, label: t("กำลังจัดเตรียม") },
  { key: OrderStatus.SHIPPED, label: t("จัดส่งแล้ว") },
  { key: OrderStatus.DONE, label: t("สำเร็จ") },
  { key: OrderStatus.CANCELLED, label: t("ยกเลิก##status") },
] as const;

/** Staff-driven next steps. Money states move through the fee form and payment confirmation instead. */
export const NEXT_STATUS: Record<string, { to: OrderStatus; label: string; askTracking?: boolean }[]> = {
  [OrderStatus.PAID]: [{ to: OrderStatus.PACKING, label: t("เริ่มจัดเตรียม") }],
  [OrderStatus.PACKING]: [{ to: OrderStatus.SHIPPED, label: t("ฝากขนส่งแล้ว"), askTracking: true }, { to: OrderStatus.DONE, label: t("ลูกค้ารับของแล้ว") }],
  [OrderStatus.SHIPPED]: [{ to: OrderStatus.DONE, label: t("ลูกค้ารับของแล้ว") }],
};

/** The goods are still at the shop: the order can be cancelled or packed at another branch. */
export const STILL_HERE = new Set<string>([OrderStatus.PENDING_QUOTE, OrderStatus.WAITING_PAYMENT, OrderStatus.PAID, OrderStatus.PACKING]);

/** Where a promotion or coupon is in its life (`state` in the API), with the look of its pill. */
export const RUN_STATE: Record<string, { label: string; cls: string; glyph: string }> = {
  running: { label: t("กำลังใช้"), cls: "done", glyph: "●" },
  scheduled: { label: t("ตั้งเวลาไว้"), cls: "paid", glyph: "○" },
  ended: { label: t("หมดเวลาแล้ว"), cls: "wait", glyph: "✓" },
  exhausted: { label: t("ใช้ครบแล้ว"), cls: "wait", glyph: "◐" },
  off: { label: t("ปิดอยู่"), cls: "cancel", glyph: "✕" },
};
