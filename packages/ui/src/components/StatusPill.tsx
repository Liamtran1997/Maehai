export type PillStatus = "waiting" | "review" | "paid" | "packing" | "ready" | "shipped" | "done" | "cancelled";

const META: Record<PillStatus, { label: string; glyph: string; cls: string }> = {
  waiting: { label: "รอชำระเงิน", glyph: "○", cls: "wait" },
  review: { label: "รอตรวจสลิป", glyph: "◎", cls: "paid" },
  paid: { label: "ชำระแล้ว", glyph: "●", cls: "paid" },
  packing: { label: "กำลังจัดเตรียม", glyph: "◐", cls: "pack" },
  ready: { label: "พร้อมรับที่ร้าน", glyph: "◆", cls: "done" },
  shipped: { label: "จัดส่งแล้ว", glyph: "→", cls: "ship" },
  done: { label: "สำเร็จ", glyph: "✓", cls: "done" },
  cancelled: { label: "ยกเลิก", glyph: "✕", cls: "cancel" },
};

/** An order's status in the API -> its pill. "Waiting for quote" and "waiting for payment" both show as waiting.
 * "review" is a waiting order whose slip has arrived; the payment says so, not the order. */
export const ORDER_PILL: Record<string, Exclude<PillStatus, "review">> = {
  pending_quote: "waiting", waiting_payment: "waiting", paid: "paid", packing: "packing", ready: "ready", shipped: "shipped", done: "done", cancelled: "cancelled",
};

/** The label is Thai unless another one is given. */
export function StatusPill({ status, label }: { status: PillStatus; label?: string }) {
  const m = META[status];
  return (
    <span className={`mh-status mh-status--${m.cls}`} data-glyph={m.glyph}>
      {label ?? m.label}
    </span>
  );
}
