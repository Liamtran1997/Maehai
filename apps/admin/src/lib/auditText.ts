import { AuditAction, discountText, money, type Discount } from "@maehai/api-client";
import type { AuditEntry } from "./api";
import { label, lang, showDate, t, unitText } from "../i18n";

type Change = { sku: string; old_satang: number | null; new_satang: number };
const list = (codes: unknown) => (codes as string[]).join(", ") || "—";
const or = (value: unknown, none: string) => (value === null || value === undefined ? none : String(value));

/** What happened, from the facts in the log entry. What staff typed (a note, a reason) follows as it is. */
function facts(a: AuditEntry): string[] {
  const d = a.data as Record<string, any>;     // each action has its own facts, see audit() calls in the API
  switch (a.action) {
    case AuditAction.PRODUCT_CREATE:
    case AuditAction.PRICE_CHANGE:
      return ((d.changes ?? []) as Change[]).map((c) => (c.old_satang === null ? `${c.sku}: ${money(c.new_satang, true)}` : `${c.sku}: ${money(c.old_satang, true)} → ${money(c.new_satang, true)}`));
    case AuditAction.PROMOTION_CREATE:
    case AuditAction.PROMOTION_UPDATE:
    case AuditAction.COUPON_CREATE:
    case AuditAction.COUPON_UPDATE:
      return d.discount ? [discountText(d.discount as Discount, lang)] : [];
    case AuditAction.STAFF_CREATE:
      return d.role ? [t("ตำแหน่ง {0}", label("Role", d.role))] : [];
    case AuditAction.STAFF_UPDATE:
      return [
        d.role && t("ตำแหน่ง {0}", `${label("Role", d.role[0])} → ${label("Role", d.role[1])}`),
        "active" in d && (d.active ? t("เปิดบัญชี") : t("ปิดบัญชี")),
        d.branches && t("สาขา {0}", `${list(d.branches[0])} → ${list(d.branches[1])}`),
      ].filter(Boolean);
    case AuditAction.ORDER_CANCEL_PAID:
      return d.status ? [t("สถานะก่อนยกเลิก: {0}", label("OrderStatus", d.status))] : [];
    case AuditAction.ORDER_REFUND:
      return d.method ? [money(d.amount_satang), label("RefundMethod", d.method), d.reference].filter(Boolean) : [];
    case AuditAction.PAYMENT_ACCOUNT_SWITCH:
      return d.old ? [t("แทน {0}", d.old)] : [];
    case AuditAction.PAYMENT_CONFIRM:
      return [money(d.amount_satang), d.account, label("PaymentStatus", d.status), d.reference].filter(Boolean);
    case AuditAction.PAYMENT_METHOD_SWITCH:
      return [d.enabled ? t("เปิดรับ") : t("ปิดรับ")];
    case AuditAction.PAYMENT_REJECT:
      return d.account ? [d.account] : [];
    case AuditAction.CAMPAIGN_DUPLICATE:
      return d.from_id ? [t("จากแคมเปญ {0}", d.from_id)] : [];
    case AuditAction.INVENTORY_COUNT_APPROVE:
      return d.branch ? [t("สาขา {0}", d.branch)] : [];
    case AuditAction.INVENTORY_DAY_CLOSE:
      return "lines" in d ? [t("ขายหน้าร้าน {0} รายการ", d.lines)] : [];
    case AuditAction.INVENTORY_WASTE_OVER_LIMIT:
      return d.waste_kind ? [`${d.quantity} ${unitText(d.unit)}`, label("WasteKind", d.waste_kind)] : [];
    case AuditAction.INVENTORY_LINE_GROUP:
      return "own_group" in d ? [d.own_group ? t("ใช้กลุ่ม LINE ของสาขา") : t("ใช้กลุ่ม LINE กลาง")] : [];
    case AuditAction.INVENTORY_LEVEL_SETTINGS:
      return "online_quota" in d ? [t("โควตาออนไลน์ {0}", or(d.online_quota, t("ไม่จำกัด"))), t("จุดเตือน {0}", or(d.low_stock_threshold, t("ค่ากลาง")))] : [];
    case AuditAction.INVENTORY_IMPORT:
      return "rows" in d ? [t("{0} แถว เปลี่ยน {1} รายการ", d.rows, d.changed)] : [];
    case AuditAction.INVENTORY_TRACK:
      return "track" in d ? [d.track ? t("เปิดนับสต็อก") : t("ปิดนับสต็อก")] : [];
    case AuditAction.SHOP_CLOSE_DAYS:
    case AuditAction.SHOP_OPEN_DAY:
      return d.first ? [d.first === d.last ? showDate(d.first) : `${showDate(d.first)} – ${showDate(d.last)}`] : [];
    default:
      return [];
  }
}

export const auditText = (a: AuditEntry) => [...facts(a), a.detail].filter(Boolean).join(" · ");
