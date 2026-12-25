import { createApiClient, type Schemas } from "@maehai/api-client";
import type { BandColor } from "@maehai/ui";
import type { Lang } from "../i18n";

export type Product = Schemas["ProductListOut"];
export type ProductDetail = Schemas["ProductOut"];
export type Category = Schemas["CategoryOut"];

const BASE_URL = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const get = async (req: Request): Promise<Response> => {
  // While the API is replaced during an update it cannot be reached for a few seconds. Waiting is better than an error page.
  for (let left = 12; ; left--) {
    try { return await fetch(req.clone(), { cache: "no-store" }); }
    catch (e) { if (!left || req.method !== "GET") throw e; await new Promise((r) => setTimeout(r, 500)); }
  }
};
/** Always fresh: prices and promotions must match what the order is charged, to the second.
 * (A cached page could show a promotion that has already ended. The API is cheap enough to ask every time.) */
const make = (headers: Record<string, string>) => createApiClient(BASE_URL, { headers, fetch: get });
const client = { th: make({}), en: make({ "X-Language": "en" }) } satisfies Record<Lang, unknown>;

function unwrap<T>(res: { data?: T; error?: unknown; response: Response }): T {
  if (res.data === undefined) throw new Error(`API ${res.response.status} ${res.response.url}`);
  return res.data;
}

export async function getCategories(lang: Lang): Promise<Category[]> {
  return unwrap(await client[lang].GET("/api/catalog/categories"));
}

export async function getProducts(lang: Lang, params: { category?: string; q?: string; featured?: boolean } = {}): Promise<Product[]> {
  return unwrap(await client[lang].GET("/api/catalog/products", { params: { query: params } }));
}

/** Returns null when the product does not exist or is hidden. */
export async function getProduct(lang: Lang, slug: string): Promise<ProductDetail | null> {
  const res = await client[lang].GET("/api/catalog/products/{slug}", { params: { path: { slug } } });
  if (res.response.status === 404) return null;
  return unwrap(res);
}

/** The log artwork only knows yellow and red rubber bands. */
export const toBands = (bands: string[]): BandColor[] =>
  bands.filter((b): b is BandColor => b === "yellow" || b === "red");

export type Campaign = Schemas["PublicCampaignOut"];

/** The campaign to show now, or the one a staff preview token names. Null when nothing is running. */
export async function getCampaign(lang: Lang, preview?: string): Promise<Campaign | null> {
  const res = await client[lang].GET("/api/shop/campaign/current", { params: { query: { preview: preview ?? "" } } });
  return res.data ?? null;
}
