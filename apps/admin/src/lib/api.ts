import { asNotice, createApiClient, noticeText, type Schemas } from "@maehai/api-client";
import { LANG_HEADERS, lang, t } from "../i18n";
import { sessionEnded } from "./session";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export type Order = Schemas["OrderOut"];
export type OrderSummary = Schemas["OrderSummaryOut"];
export type Payment = Schemas["PaymentOut"];
export type AdminProduct = Schemas["AdminProductOut"];
export type ProductIn = Schemas["ProductIn"];
export type Category = Schemas["CategoryOut"];
export type AdminCategory = Schemas["AdminCategoryOut"];
export type Promotion = Schemas["PromotionOut"];
export type Coupon = Schemas["CouponOut"];
export type Me = Schemas["MeOut"];
export type ProductImage = Schemas["ProductImageOut"];
export type StaffMember = Schemas["StaffOut"];
export type AuditEntry = Schemas["AuditOut"];
export type CouponIn = Schemas["CouponIn"];
export type PromotionIn = Schemas["PromotionIn"];
export type Campaign = Schemas["CampaignOut"];
export type CampaignIn = Schemas["CampaignIn"];

export const api = createApiClient(API_URL, { credentials: "include" });

/** Django checks this token on every write made with the session cookie. */
function csrfToken(): string | null {
  const value = document.cookie.split("; ").find((c) => c.startsWith("csrftoken="))?.split("=")[1];
  return value ? decodeURIComponent(value) : null;
}

api.use({
  onRequest({ request }) {
    for (const [k, v] of Object.entries(LANG_HEADERS)) request.headers.set(k, v);
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const token = csrfToken();
      if (token) request.headers.set("X-CSRFToken", token);
    }
    return request;
  },
  onResponse({ request, response }) {
    if (response.status === 401 && !new URL(request.url).pathname.startsWith("/api/auth/")) sessionEnded();
  },
});

export class ApiError extends Error {
  /** `code` as the API sent it, for the few places that act on it. */
  constructor(public status: number, message: string, public code = "") {
    super(message);
  }
}

/** The refusal in the reader's language. The API sends a code; the wording is in @maehai/api-client. */
export function refusalText(body: unknown, status: number): string {
  const notice = asNotice(body);
  return notice ? noticeText(notice, lang) : t("เกิดข้อผิดพลาด ({0})", status);
}

/** Turns an openapi-fetch result into data or a thrown ApiError with a message staff can read. */
export function unwrap<T>(res: { data?: T; error?: unknown; response: Response }): T {
  if (res.data !== undefined) return res.data;
  throw new ApiError(res.response.status, refusalText(res.error, res.response.status), asNotice(res.error)?.code);
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : t("เกิดข้อผิดพลาด"));

/** Baht text typed by staff ("120" or "1,250.50") to integer satang. Returns null if invalid. */
export function bahtToSatang(text: string): number | null {
  const t = text.replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

/** An amount for an input that staff can edit: 6050 -> "60.5". The reverse of bahtToSatang. */
export const satangToInput = (satang: number) => String(satang / 100);

/** Multipart upload with the session cookie and CSRF header (openapi-fetch is JSON-only). */
export async function uploadFile<T>(path: string, field: string, file: File): Promise<T> {
  const fd = new FormData();
  fd.append(field, file);
  const token = csrfToken();
  const r = await fetch(`${API_URL}${path}`, { method: "POST", body: fd, credentials: "include", headers: { ...LANG_HEADERS, ...(token ? { "X-CSRFToken": token } : {}) } });
  const body = await r.json().catch(() => ({}));
  if (r.status === 401) sessionEnded();
  if (!r.ok) throw new ApiError(r.status, refusalText(body, r.status));
  return body as T;
}
