import type { Metadata } from "next";
import { to, type Lang } from "./index";
import { ui } from "./ui";

/** Public address of the shop, needed for the links that tell search engines about the other language. */
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");

/** Page title with the shop's name, and where to find the same page in the other language. */
export function pageMeta(lang: Lang, path: string, title?: string): Metadata {
  const t = ui(lang);
  return {
    title: title ? `${title} | ${t.shopName}` : t.shopName,
    description: t.shopTagline,
    alternates: SITE ? {
      canonical: SITE + to(lang, path),
      languages: { th: SITE + path, en: SITE + to("en", path), "x-default": SITE + path },
    } : undefined,
  };
}
