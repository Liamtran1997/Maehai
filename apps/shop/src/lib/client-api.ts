"use client";
import { asNotice, createApiClient, noticeText, type Schemas } from "@maehai/api-client";
import { currentLang } from "../i18n";
import { ui } from "../i18n/ui";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const api = createApiClient(API_URL);

/** Asks for the shop's own content (product names, descriptions) in English on the English pages. Messages come as codes either way. */
export const LANG_HEADERS = (): Record<string, string> => (currentLang() === "en" ? { "X-Language": "en" } : {});

api.use({
  onRequest({ request }) {
    for (const [k, v] of Object.entries(LANG_HEADERS())) request.headers.set(k, v);
    return request;
  },
});

export type Order = Schemas["OrderOut"];
export type Payment = Schemas["PaymentOut"];
export type ShippingMethod = Schemas["ShippingMethodOut"];
/** Method code -> what it is short of. Empty = the whole cart is there. */
export type MethodStock = Record<string, Schemas["MethodStockOut"]["short"]>;

/** Why the API refused, in the customer's language. It sends a code; the wording is in @maehai/api-client. */
export function errorText(body: unknown): string {
  const lang = currentLang();
  const notice = asNotice(body);
  return notice ? noticeText(notice, lang) : ui(lang).unknownError;
}
