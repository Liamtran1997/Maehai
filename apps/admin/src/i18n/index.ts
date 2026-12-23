import { formatDate } from "@maehai/ui";
import { EN } from "./en";

/** Back office language. Thai unless this browser was switched to English (docs/specs/english.md, part 5). */
const KEY = "maehai.admin.lang";
export type Lang = "th" | "en";

function saved(): Lang {
  try { return localStorage.getItem(KEY) === "en" ? "en" : "th"; } catch { return "th"; }
}

/** Fixed while the page is open: switching reloads it, so texts outside components can use t() too. */
export const lang: Lang = saved();
export const locale = lang === "th" ? "th-TH" : "en-GB";
document.documentElement.lang = lang;

export function switchLang(to: Lang) {
  try { localStorage.setItem(KEY, to); } catch { return; }     // storage is blocked: stay in Thai
  location.reload();
}

export type Text = keyof typeof EN;

/** A Thai text in the chosen language; {0}, {1}… are filled with `values`. A text without English does not compile.
 * "ยกเลิก##status" tells apart two meanings of the same Thai word; what follows ## is never shown. */
export function t(text: Text, ...values: (string | number)[]): string {
  const out = lang === "en" ? EN[text] : text.split("##")[0];
  return values.length ? out.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)])) : out;
}

/** Asks the API for English messages and labels. Thai needs no header. */
export const LANG_HEADERS: Record<string, string> = lang === "en" ? { "X-Language": "en" } : {};

export const showDate = (d: Date | string) => formatDate(d, lang);

/** Products are counted in "ชิ้น"; the units of materials are typed by staff and stay as they are. */
export const unitText = (unit: string) => (unit === "ชิ้น" ? t("ชิ้น") : unit);
