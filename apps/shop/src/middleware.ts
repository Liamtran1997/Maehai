import { NextResponse, type NextRequest } from "next/server";

/** Pages live in app/[lang]. Thai has no prefix in the address: /cart is served by /th/cart without the customer seeing it.
 * The browser's language is not looked at on purpose (docs/specs/english.md). */
export function middleware(req: NextRequest) {
  const url = req.nextUrl.clone();
  const { pathname } = url;
  if (pathname === "/en" || pathname.startsWith("/en/")) return NextResponse.next();
  if (pathname === "/th" || pathname.startsWith("/th/")) {          // one address per page
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  url.pathname = `/th${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/((?!_next/|.*\\.).*)"] };       // everything but build files and pictures
