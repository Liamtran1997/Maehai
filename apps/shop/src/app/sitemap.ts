import type { MetadataRoute } from "next";
import { to } from "../i18n";
import { SITE } from "../i18n/meta";
import { getProducts } from "../lib/api";

export const dynamic = "force-dynamic";       // the products of today

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!SITE) return [];
  const products = await getProducts("th");
  const entry = (path: string, images?: string[]) => (["th", "en"] as const).map((lang) => ({
    url: SITE + to(lang, path), alternates: { languages: { th: SITE + to("th", path), en: SITE + to("en", path) } }, ...(images?.length && { images }),
  }));
  return [entry("/"), entry("/products"), entry("/terms"), entry("/privacy"),
    ...products.map((p) => entry(`/products/${p.slug}`, p.image_url ? [p.image_url] : undefined))].flat();
}
