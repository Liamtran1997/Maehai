"use client";
import { useState } from "react";
import { to } from "../i18n";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { track } from "../lib/analytics";
import { MAX_QTY, useCart } from "../lib/cart";
import { api, type Order } from "../lib/client-api";

type Result = { added: number; missing: string[]; fewer: string[] };

/** Puts the goods of an earlier order in the cart again: today's price, and no more than is left. */
export function Reorder({ items }: { items: Order["items"] }) {
  const lang = useLang();
  const u = ui(lang);
  const t = u.reorder;
  const cart = useCart();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [failed, setFailed] = useState(false);

  async function again() {
    setBusy(true); setFailed(false); setResult(null);
    const slugs = [...new Set(items.map((i) => i.slug))];
    const found = await Promise.all(slugs.map((slug) => api.GET("/api/catalog/products/{slug}", { params: { path: { slug } } }).catch(() => null)));
    setBusy(false);
    // Not found means it is no longer sold. Anything else means we could not ask, and must not say so.
    if (found.some((r) => !r || (!r.data && r.response.status !== 404))) return setFailed(true);
    const out: Result = { added: 0, missing: [], fewer: [] };
    for (const i of items) {
      const product = found[slugs.indexOf(i.slug)]?.data;
      const v = product?.variants.find((x) => x.sku === i.sku);
      const name = `${i.product_name} (${i.variant_label})`;
      const inCart = cart.lines.find((l) => l.sku === i.sku)?.quantity ?? 0;
      const quantity = v ? Math.min(i.quantity, Math.min(v.available ?? MAX_QTY, MAX_QTY) - inCart) : 0;
      if (!product || !v || (quantity <= 0 && inCart === 0)) { out.missing.push(name); continue; }
      if (quantity < i.quantity) out.fewer.push(name);
      if (quantity <= 0) continue;
      cart.add({ sku: v.sku, slug: product.slug, productName: product.name, variantLabel: v.label, lang, unitPriceSatang: v.price_satang, quantity, imageUrl: product.thumb_url ?? product.image_url });
      track("add_to_cart", { slug: product.slug, qty: quantity, value: v.price_satang * quantity });
      out.added += 1;
    }
    setResult(out);
  }

  return (
    <div className="reorder">
      <button type="button" className="mh-btn mh-btn--secondary" disabled={busy} onClick={() => void again()}>{busy ? t.adding : t.button}</button>
      <div aria-live="polite">
        {failed && <div className="notice notice--warn"><p>{u.netError}</p></div>}
        {result && result.added > 0 && <div className="notice notice--ok"><p>{t.added(result.added)} <a className="bold" href={to(lang, "/cart")}>{u.buy.viewCart}</a></p></div>}
        {result && result.fewer.length > 0 && <div className="notice notice--warn"><p>{t.fewer(result.fewer.join(", "))}</p></div>}
        {result && result.missing.length > 0 && <div className="notice notice--warn"><p>{t.missing(result.missing.join(", "))}</p></div>}
      </div>
    </div>
  );
}
