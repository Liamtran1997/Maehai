"use client";
import { to } from "../i18n";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { useCart } from "../lib/cart";

export function CartLink() {
  const { count } = useCart();
  const lang = useLang();
  const t = ui(lang);
  return (
    <a className="icon-btn" href={to(lang, "/cart")} aria-label={t.cartCount(count)}>
      <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.5 11h10L20 7H6.5" /><circle cx="9" cy="19" r="1.5" /><circle cx="17" cy="19" r="1.5" /></svg>
      <span className="lbl" aria-hidden="true">{t.cart}</span>
      {count > 0 && <span className="count">{count}</span>}
    </a>
  );
}
