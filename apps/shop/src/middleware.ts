import { NextResponse, type NextRequest } from "next/server";
import { ui } from "./i18n/ui";
import { tooMany, visitor } from "./lib/page-limit";
import { plainPage } from "./lib/plain-page";

const PROXIES = Number(process.env.TRUSTED_PROXY_COUNT ?? "1");       // as in the API: how many of our proxies are in front

/** Pages live in app/[lang]. Thai has no prefix in the address: /cart is served by /th/cart without the customer seeing it.
 * The browser's language is not looked at on purpose (docs/specs/english.md). */
export function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  const { pathname } = url;
  const address = visitor(req.headers.get("x-forwarded-for"), PROXIES);
  const wait = address ? tooMany(address) : 0;
  if (wait) {
    const lang = pathname === "/en" || pathname.startsWith("/en/") ? "en" : "th";
    const t = ui(lang).app;
    return new NextResponse(plainPage(lang, { title: t.busyTitle, body: t.busyBody, button: t.offlineRetry }), {
      status: 429, headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": String(wait), "Cache-Control": "no-store" } });
  }
  if (pathname === "/en" || pathname.startsWith("/en/")) return NextResponse.next();
  if (pathname === "/th" || pathname.startsWith("/th/")) {          // one address per page
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  url.pathname = `/th${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/((?!_next/|.*\\.).*)"] };       // everything but build files and pictures
