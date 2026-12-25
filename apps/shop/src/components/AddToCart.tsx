"use client";
import { formatTHB } from "@maehai/ui";
import { useState } from "react";
import { to } from "../i18n";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { MAX_QTY, useCart } from "../lib/cart";
import { Stepper } from "./Stepper";
import { track } from "../lib/analytics";

type Variant = {
  sku: string; label: string; price_satang: number; weight_grams: number | null; available?: number | null;
  original_price_satang?: number | null; restock_alert_url?: string | null;
};

const soldOut = (v: Variant) => v.available === 0;

export function AddToCart({ slug, productName, variants, imageUrl }: { slug: string; productName: string; variants: Variant[]; imageUrl?: string | null }) {
  const cart = useCart();
  const lang = useLang();
  const u = ui(lang);
  const t = u.buy;
  const firstOk = variants.filter((v) => !soldOut(v));
  const [sku, setSku] = useState((firstOk[Math.min(1, firstOk.length - 1)] ?? variants[0])?.sku ?? "");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const v = variants.find((x) => x.sku === sku);
  if (!v) return null;
  const max = v.available ?? 99;           // null = not counted
  const low = v.available != null && v.available > 0 && v.available <= 5;

  const addToCart = () => {
    cart.add({ sku: v.sku, slug, productName, variantLabel: v.label, lang, unitPriceSatang: v.price_satang, quantity: qty, imageUrl });
    setAdded(true);
    track("add_to_cart", { slug, qty, value: v.price_satang * qty });
  };
  const total = formatTHB(v.price_satang * qty, { hideZeroSatang: true });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <p className={`pdp-price num${v.original_price_satang ? " mh-price--sale" : ""}`} style={v.original_price_satang ? { color: "var(--band-red)" } : undefined}>
          {formatTHB(v.price_satang, { hideZeroSatang: true })}
          {v.original_price_satang ? <s className="sm ink-muted" style={{ marginLeft: 8, font: "400 15px/1.4 var(--font-sans)" }}>{formatTHB(v.original_price_satang, { hideZeroSatang: true })}</s> : null}
          {" "}<small>/ {t.perSize(v.label)}</small>
        </p>
      </div>
      <div className="mh-field">
        <span className="mh-label" id="sz">{t.size}</span>
        <div className="sizes" role="radiogroup" aria-labelledby="sz">
          {variants.map((x) => (
            <button key={x.sku} type="button" role="radio" aria-checked={x.sku === sku} className="size" disabled={soldOut(x)}
              onClick={() => { setSku(x.sku); setQty(1); setAdded(false); }}>
              <b>{x.label}</b>
              {x.weight_grams ? <small>{x.weight_grams.toLocaleString("en-US")} {t.grams}</small> : null}
              <span className="p">{soldOut(x) ? u.soldOut : formatTHB(x.price_satang, { hideZeroSatang: true })}</span>
            </button>
          ))}
        </div>
      </div>
      {low && <p className="sm" style={{ color: "var(--warning)" }} role="status">{t.left(v.available!)}</p>}
      <div className="buyrow">
        <Stepper name={productName} value={qty} max={Math.max(1, Math.min(MAX_QTY, max))} onChange={(n) => { setQty(n); setAdded(false); }} />
        <button className="mh-btn mh-btn--accent" type="button" disabled={soldOut(v)} onClick={addToCart}>
          <svg className="ic ic--sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.5 11h10L20 7H6.5" /><circle cx="9" cy="19" r="1.5" /><circle cx="17" cy="19" r="1.5" /></svg>
          {t.add} · {total}
        </button>
      </div>
      {variants.filter((x) => soldOut(x) && x.restock_alert_url).map((x) => (
        <div key={x.sku} className="notice notice--info">
          <p>{t.soldOutSize(x.label)} <a className="bold" href={x.restock_alert_url!} target="_blank" rel="noreferrer">{t.tellMe}</a></p>
        </div>
      ))}
      <div aria-live="polite">
        {added && (
          <div className="notice notice--ok">
            <p>{t.added(productName, v.label, qty)} <a href={to(lang, "/cart")} className="bold">{t.viewCart}</a></p>
          </div>
        )}
      </div>
      {/* Phone: the buy button stays at the bottom edge while the customer reads the rest of the page. */}
      <div className="buybar">
        {added
          ? <a className="tot tot--added" href={to(lang, "/cart")}><b>✓ {t.addedShort}</b><small>{t.viewCart}</small></a>
          : <span className="tot"><small>{t.total(qty, v.label)}</small><b>{total}</b></span>}
        <button className="mh-btn mh-btn--accent" type="button" disabled={soldOut(v)} onClick={addToCart}>{t.add}</button>
      </div>
    </div>
  );
}
