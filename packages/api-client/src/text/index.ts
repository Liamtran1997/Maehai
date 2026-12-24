/** Turns what the API sends (codes, enum values, facts) into Thai or English. The API itself never sends wording. */
import { OrderEventKind, type MessageCode } from "../enums";
import { LABELS, type LabelledEnum } from "./labels";
import { MESSAGES } from "./messages";
import { money, paramText } from "./params";

export { money } from "./params";
export type { LabelledEnum } from "./labels";

export type Lang = "th" | "en";
export type Text = Record<Lang, string>;
/** An error body, or a notice inside a response. `detail` is English, for developers. */
export type Notice = { code: string; detail?: string; params?: Record<string, unknown> };
export type Discount = { kind: string; value: number; max_satang?: number | null };
export type OrderEvent = { kind: string; detail: string; data: Record<string, unknown> };

/** The wording for a code. A code this build does not know (the API was updated first) falls back to its English detail. */
export function noticeText(n: Notice, lang: Lang): string {
  const text = MESSAGES[n.code as MessageCode]?.[lang];
  if (text === undefined) return n.detail || n.code;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (n.params && name in n.params ? paramText(name, n.params[name], lang) : whole));
}

/** The body of a refused request, or null when it did not come from our API (a proxy error page, for example). */
export function asNotice(body: unknown): Notice | null {
  return body !== null && typeof body === "object" && typeof (body as Notice).code === "string" ? (body as Notice) : null;
}

/** The name of an enum value, such as label("OrderStatus", "paid", "th"). An unknown value is shown as it is. */
export function label(name: LabelledEnum, value: string, lang: Lang): string {
  return (LABELS[name] as Record<string, Text>)[value]?.[lang] ?? value;
}

/** "ลด 10% (สูงสุด ฿50)" or "10% off (up to ฿50)". */
export function discountText(d: Discount, lang: Lang): string {
  if (d.kind === "free_shipping") return lang === "th" ? "ส่งฟรี" : "Free delivery";
  const amount = d.kind === "percent" ? `${d.value}%` : money(d.value, true);
  const cap = d.kind === "percent" && d.max_satang ? money(d.max_satang, true) : null;
  if (lang === "th") return `ลด ${amount}${cap ? ` (สูงสุด ${cap})` : ""}`;
  return `${amount} off${cap ? ` (up to ${cap})` : ""}`;
}

/** "31 ธ.ค. 2569" or "31 Dec 2026" for a YYYY-MM-DD. */
const day = (iso: unknown, lang: Lang) => new Date(String(iso)).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** One line of an order's history. Text staff typed (a tracking number, a reason) is added as it is. */
export function orderEventText(e: OrderEvent, lang: Lang): string {
  const th = lang === "th";
  const d = e.data;
  const amount = typeof d.amount_satang === "number" ? money(d.amount_satang) : "";
  switch (e.kind) {
    case OrderEventKind.TERMS: return th ? "ลูกค้ายอมรับเงื่อนไขแล้ว" : "Terms accepted";
    case OrderEventKind.SLIP_SUBMITTED: return `${th ? "ส่งสลิปแล้ว" : "Slip sent"} ${amount || e.detail}`;
    case OrderEventKind.FEE_QUOTED: if (amount) return `${th ? "ค่าจัดส่ง" : "Delivery fee"} ${amount}${d.changed ? (th ? " (แก้ไข)" : " (updated)") : ""}`; break;
    case OrderEventKind.REFUNDED: if (amount) return `${th ? "คืนเงินแล้ว" : "Refunded"} ${amount}`; break;
    case OrderEventKind.DATE: if (d.to_date) return `${th ? "เปลี่ยนวันนัดรับ" : "Date changed"}: ${day(d.from_date, lang)} → ${day(d.to_date, lang)}`; break;
    case OrderEventKind.BRANCH: if (d.name) return `${th ? "จัดจากสาขา" : "Prepared at"} ${String(d.name)}`; break;
    case OrderEventKind.PAYMENT_REJECTED: return `${th ? "สลิปไม่ผ่าน" : "Slip refused"}${e.detail ? `: ${e.detail}` : ""}`;
    case OrderEventKind.PAYMENT_SHORT: return th ? `ได้รับเงิน ${amount} ยังขาด ${money(Number(d.missing_satang))}` : `${amount} received, ${money(Number(d.missing_satang))} missing`;
    case OrderEventKind.PAYMENT_SURPLUS: return th ? `ได้รับเงิน ${amount} ที่ต้องคืนลูกค้า` : `${amount} received that has to be sent back`;
    case OrderEventKind.STATUS: if (typeof d.to === "string") {
      const why = d.reason === "unpaid" ? timedOut(Number(d.minutes), lang) : e.detail;
      return `${label("OrderStatus", d.to, lang)}${why ? `: ${why}` : ""}`;
    }
  }
  return e.detail || e.kind;      // written before events were stored as data
}

function timedOut(minutes: number, lang: Lang): string {
  const hours = minutes % 60 === 0 && minutes > 60 ? minutes / 60 : null;
  if (lang === "th") return `หมดเวลาชำระเงิน ${hours ? `${hours} ชั่วโมง` : `${minutes} นาที`}`;
  return `not paid within ${hours ? `${hours} hours` : `${minutes} minutes`}`;
}
