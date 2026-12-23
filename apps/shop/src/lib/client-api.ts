"use client";
import { createApiClient, type Schemas } from "@maehai/api-client";
import { currentLang } from "../i18n";
import { ui } from "../i18n/ui";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const api = createApiClient(API_URL);

/** Asks the API for English on the English pages. Thai needs no header: it is what the API speaks by default. */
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

/** FastAPI/Ninja error bodies are {detail: string} or a list of validation items. Return a text for the customer, in their language. */
export function errorText(err: unknown): string {
  const t = ui(currentLang());
  const d = (err as { detail?: unknown } | undefined)?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d.length) return t.invalidInput;
  return t.unknownError;
}
