import type { Metadata } from "next";
import { to, type Lang } from "./index";
import { ui } from "./ui";

/** Public address of the shop, needed for the links that tell search engines about the other language. */
export const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");

type Options = {
  /** What the page is about, for search results and shared links. The shop's own line when left out. */
  description?: string;
  /** Full addresses. The first is the picture LINE and Facebook show. */
  images?: string[];
  /** Pages about one visitor (cart, checkout, tracking) are not for search engines. */
  personal?: boolean;
};

const LOGO = "/brand/logo.png";
const short = (text: string) => { const one = text.replace(/\s+/g, " ").trim(); return one.length > 160 ? `${one.slice(0, 157).trimEnd()}…` : one; };

/** Page title with the shop's name, where to find the page in the other language, and how a shared link looks. */
export function pageMeta(lang: Lang, path: string, title?: string, { description, images, personal }: Options = {}): Metadata {
  const t = ui(lang);
  const full = title ? `${title} | ${t.shopName}` : t.shopName;
  const about = description?.trim() ? short(description) : t.shopTagline;
  const shown = images?.length ? images : SITE ? [SITE + LOGO] : [];
  return {
    title: full,
    description: about,
    alternates: SITE && !personal ? {
      canonical: SITE + to(lang, path),
      languages: { th: SITE + path, en: SITE + to("en", path), "x-default": SITE + path },
    } : undefined,
    robots: personal ? { index: false } : undefined,
    openGraph: { type: "website", siteName: t.shopName, title: title ?? t.shopName, description: about, locale: lang === "th" ? "th_TH" : "en_US", images: shown, ...(SITE && { url: SITE + to(lang, path) }) },
    twitter: { card: images?.length ? "summary_large_image" : "summary" },
  };
}
