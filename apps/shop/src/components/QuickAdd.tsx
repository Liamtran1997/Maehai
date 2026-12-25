"use client";
import { formatTHB } from "@maehai/ui";
import { useEffect, useState } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { track } from "../lib/analytics";
import { MAX_QTY, useCart } from "../lib/cart";
import type { Product } from "../lib/api";

/** The button on the card of a product with one size: straight into the cart, without opening the product. */
export function QuickAdd({ product: p, size }: { product: Pick<Product, "slug" | "name" | "thumb_url" | "image_url">; size: NonNullable<Product["only_size"]> }) {
  const lang = useLang();
  const t = ui(lang).buy;
  const cart = useCart();
  const [added, setAdded] = useState(0);
  useEffect(() => {
    if (!added) return;
    const id = setTimeout(() => setAdded(0), 2000);
    return () => clearTimeout(id);
  }, [added]);
  const inCart = cart.lines.find((l) => l.sku === size.sku)?.quantity ?? 0;
  const all = inCart >= Math.min(MAX_QTY, size.available ?? MAX_QTY);      // every one there is, is in the cart already

  function add() {
    cart.add({ sku: size.sku, slug: p.slug, productName: p.name, variantLabel: size.label, lang, unitPriceSatang: size.price_satang, quantity: 1, imageUrl: p.thumb_url ?? p.image_url });
    track("add_to_cart", { slug: p.slug, qty: 1, value: size.price_satang });
    setAdded((n) => n + 1);
  }
  return (
    <>
      <button type="button" className={`mh-card__go mh-card__add${added ? " mh-card__add--done" : ""}`} disabled={!cart.ready || all} onClick={add}
        aria-label={t.quick(p.name, formatTHB(size.price_satang, { hideZeroSatang: true }))}>
        <svg className="ic ic--sm" viewBox="0 0 24 24" aria-hidden="true"><path d={added ? "M5 12l5 5 9-10" : "M12 5v14M5 12h14"} /></svg>
        <span>{added ? t.addedShort : t.quickShort}</span>
      </button>
      <span className="offscreen" aria-live="polite">{added > 0 && t.added(p.name, size.label, 1)}</span>
    </>
  );
}
