import { OrderStatus } from "@maehai/api-client";
import { ORDER_PILL, type PillStatus } from "@maehai/ui";
import { t } from "../i18n";

const PILL_LABEL: Record<PillStatus, string> = {
  waiting: t("รอชำระเงิน"), review: t("รอตรวจสลิป"), paid: t("ชำระแล้ว"), packing: t("กำลังจัดเตรียม"), shipped: t("จัดส่งแล้ว"), done: t("สำเร็จ"), cancelled: t("ยกเลิก##status"),
};

/** The pill of an order. Waiting has three meanings for staff: the shop owes a fee, the customer owes money, or a slip needs checking. */
export function orderPill(o: { status: string; slip_to_check: boolean }): { status: PillStatus; label: string } {
  if (o.status === OrderStatus.PENDING_QUOTE) return { status: "waiting", label: t("รอแจ้งค่าส่ง") };
  const status = o.status === OrderStatus.WAITING_PAYMENT && o.slip_to_check ? "review" : ORDER_PILL[o.status] ?? "waiting";
  return { status, label: PILL_LABEL[status] };
}

/** Not a status of the order: orders with a slip nobody has checked. */
export const SLIP_TAB = "slip";

export const STATUS_TABS = [
  { key: "", label: t("ทั้งหมด") },
  { key: OrderStatus.PENDING_QUOTE, label: t("รอแจ้งค่าส่ง") },
  { key: SLIP_TAB, label: t("สลิปรอตรวจ") },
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
