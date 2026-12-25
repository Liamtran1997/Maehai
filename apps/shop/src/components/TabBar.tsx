"use client";
import { usePathname } from "next/navigation";
import { shopPath, to } from "../i18n";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { useCart } from "../lib/cart";

const icon = (d: string) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

/** Phone-only bottom navigation. Hidden from 900px up, where the header carries the same links,
 * and while checking out, where it would cover the button that places the order. */
export function TabBar() {
  const path = shopPath(usePathname());
  const lang = useLang();
  const t = ui(lang);
  const { count } = useCart();
  if (path === "/checkout") return null;
  const cur = (href: string) => (href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined;
  return (
    <nav className="tabbar" aria-label={t.mainMenu}>
      <a href={to(lang, "/")} aria-current={cur("/")}>{icon("M4 11l8-7 8 7v9H4z")}{t.home}</a>
      <a href={to(lang, "/products")} aria-current={cur("/products")}>{icon("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z")}{t.products}</a>
      <a href={to(lang, "/track")} aria-current={cur("/track")}>{icon("M3 7h11v9H3zM14 10h4l3 3v3h-7")}{t.track}</a>
      <a href={to(lang, "/cart")} aria-current={cur("/cart")} aria-label={t.cartCount(count)}>
        {icon("M3 4h2l2.5 11h10L20 7H6.5")}{t.cart}
        {count > 0 && <span className="count" aria-hidden="true">{count}</span>}
      </a>
    </nav>
  );
}
