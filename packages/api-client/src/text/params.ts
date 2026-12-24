import { LABELS } from "./labels";
import { type Lang, type Notice, noticeText } from ".";

export const money = (satang: number, short = false) =>
  `฿${(satang / 100).toLocaleString("en-US", short && satang % 100 === 0 ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Shortage = { name: string; size: string; left: number };
type Place = { branch: string | null; quantity: number };

/** One value of a message, by the name the API gave it:
 *  *_satang money · *_status an order status · items what is short · places where goods are · problems more messages */
export function paramText(name: string, value: unknown, lang: Lang): string {
  if (name.endsWith("_satang")) return money(Number(value));
  if (name.endsWith("_status")) return LABELS.OrderStatus[value as keyof typeof LABELS.OrderStatus]?.[lang] ?? String(value);
  if (name === "items") return (value as Shortage[]).map((i) => `${i.name} (${i.size}) ${lang === "th" ? `เหลือ ${i.left}` : `${i.left} left`}`).join(", ");
  if (name === "places") return (value as Place[]).map((p) => `${p.branch ?? (lang === "th" ? "กำลังส่ง" : "On the way")} ${p.quantity}`).join(", ");
  if (name === "problems") return (value as Notice[]).map((n) => noticeText(n, lang)).join(" · ");
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}
