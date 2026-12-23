/** Thai is the shop's language and has no prefix in the address. English lives under /en (docs/specs/english.md). */
export const LANGS = ["th", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const isLang = (x: string): x is Lang => (LANGS as readonly string[]).includes(x);

/** Address of one of the shop's own pages in this language. Links to other sites are returned as they are. */
export function to(lang: Lang, path: string): string {
  if (lang === "th" || !path.startsWith("/") || path.startsWith("//") || /^\/en(?=[/?#]|$)/.test(path)) return path;
  return `/en${/^\/(?=[?#]|$)/.test(path) ? path.slice(1) : path}`;
}

/** The page without its language, the same on the server (which sees /th/cart) and in the browser (/cart). */
export const shopPath = (pathname: string): string => pathname.replace(/^\/(th|en)(?=\/|$)/, "") || "/";

/** For code outside React. Inside components use useLang(). */
export const currentLang = (): Lang => (typeof location !== "undefined" && /^\/en(?=\/|$)/.test(location.pathname) ? "en" : "th");
