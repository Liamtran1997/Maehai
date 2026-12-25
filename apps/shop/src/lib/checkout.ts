import type { Notice } from "@maehai/api-client";

/** What the customer types at checkout. */
export const BLANK = { name: "", phone: "", date: "", note: "", address_line: "", subdistrict: "", district: "", province: "", postal_code: "", method: "", coupon: "",
  /** "1" while the address is typed by hand, because the list does not have the place. */
  unlisted: "" };
export type Draft = typeof BLANK;
export type FieldName = keyof Draft | "terms";
export type FieldErrors = Partial<Record<FieldName, string>>;

/** The order of the page, so the first mistake is the topmost one. */
export const FIELD_ORDER: FieldName[] = ["method", "date", "name", "phone", "address_line", "province", "district", "subdistrict", "postal_code", "note", "coupon", "terms"];

// Kept for this tab only: it holds a name, a phone number and an address, and phones are shared.
const KEY = "maehai.checkout.v1";

export function loadDraft(): Partial<Draft> {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.keys(BLANK).filter((k) => typeof saved[k] === "string").map((k) => [k, saved[k]]));
  } catch { return {}; }
}
export function saveDraft(d: Draft) { try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode: nothing is remembered */ } }
export function clearDraft() { try { sessionStorage.removeItem(KEY); } catch { /* as above */ } }

/** Same rule as normalize_phone in the API. */
export function isThaiPhone(raw: string): boolean {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("66") && (digits.length === 11 || digits.length === 12)) digits = `0${digits.slice(2)}`;
  return /^0\d{8,9}$/.test(digits);
}

/** Which field a refusal from the API is about. Anything else is shown by the button. */
const FIELD_OF: Record<string, FieldName> = {
  BAD_PHONE: "phone", BAD_POSTAL_CODE: "postal_code", ADDRESS_INCOMPLETE: "address_line", ADDRESS_UNKNOWN: "subdistrict", DATE_TOO_SOON: "date", SHOP_CLOSED_THAT_DAY: "date",
  BAD_SHIPPING_METHOD: "method", BRANCH_IS_SHORT: "method", NOT_ENOUGH_FOR_ORDER: "method", TERMS_REQUIRED: "terms",
};
export const fieldOf = (notice: Notice | null | undefined): FieldName | undefined => (notice ? FIELD_OF[notice.code] : undefined);

/** Brings the first wrong field into view, under the fixed header, with the cursor in it. */
export function focusField(name: FieldName) {
  const el = name === "method"
    ? document.querySelector<HTMLElement>('input[name="method"]:checked') ?? document.querySelector<HTMLElement>('input[name="kind"]:checked')
    : document.getElementById(name);
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "center" });
}
