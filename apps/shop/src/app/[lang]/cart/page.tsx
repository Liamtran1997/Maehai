"use client";
import { formatTHB } from "@maehai/ui";
import { PriceChanges } from "../../../components/PriceChanges";
import { ShopHeader } from "../../../components/ShopHeader";
import { Stepper } from "../../../components/Stepper";
import { TrackOnMount } from "../../../components/Analytics";
import { useState } from "react";
import { useCart, type CartLine } from "../../../lib/cart";
import { to } from "../../../i18n";
import { useLang } from "../../../i18n/context";
import { ui } from "../../../i18n/ui";

export default function CartPage() {
  const cart = useCart();
  const lang = useLang();
  const u = ui(lang);
  const t = u.cartPage;
  const [removed, setRemoved] = useState<CartLine | null>(null);
  const remove = (l: CartLine) => { cart.setQty(l.sku, 0); setRemoved(l); };
  return (
    <>
      <ShopHeader lang={lang} />
      <section className="sec sec--tight" style={{ paddingTop: 24 }}>
        <h1 style={{ font: "500 32px/1.4 var(--font-display)" }}>{t.title}</h1>

        <div className="live" aria-live="polite">
          {removed && !cart.lines.some((l) => l.sku === removed.sku) && (
            <div className="notice notice--info"><p>{t.removed(removed.productName)} <button type="button" className="linklike" onClick={() => { cart.add(removed); setRemoved(null); }}>{t.undo}</button></p></div>
          )}
        </div>
        {cart.ready && cart.lines.length === 0 && (
          <div className="panel" style={{ textAlign: "center", padding: 32 }}>
            <p className="ink-muted">{t.empty}</p>
            <div><a className="mh-btn mh-btn--accent btn-link" href={to(lang, "/products")}>{t.choose}</a></div>
          </div>
        )}

        <PriceChanges />
        {cart.lines.length > 0 && <TrackOnMount kind="cart_view" data={{ value: cart.subtotalSatang }} />}
        {cart.lines.length > 0 && (
          <div className="cart-grid">
            <div className="panel cart-lines">
              {cart.lines.map((l, i) => (
                <div key={l.sku}>
                  {i > 0 && <hr className="hr" />}
                  <div className="cartline">
                    <a className="thumb thumb--photo" href={to(lang, `/products/${l.slug}`)} aria-hidden="true" tabIndex={-1}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {l.imageUrl ? <img src={l.imageUrl} alt="" /> : null}
                    </a>
                    <div className="grow">
                      <a className="bold" style={{ color: "var(--ink)", textDecoration: "none" }} href={to(lang, `/products/${l.slug}`)}>{l.productName}</a>
                      <p className="sm ink-muted">{l.variantLabel} · {formatTHB(l.unitPriceSatang, { hideZeroSatang: true })}</p>
                      <div className="cartline__do">
                        <Stepper small name={`${l.productName} (${l.variantLabel})`} value={l.quantity} onChange={(n) => cart.setQty(l.sku, n)} />
                        <button type="button" className="icon-btn" aria-label={t.remove(l.productName)} onClick={() => remove(l)}>
                          <svg className="ic ic--sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5" /></svg>
                        </button>
                        <b className="num">{formatTHB(l.unitPriceSatang * l.quantity, { hideZeroSatang: true })}</b>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <aside className="cart-side">
              <div className="panel">
                <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.summary}</h2>
                <div className="rowline"><span>{t.goods}</span><span className="mh-price num">{formatTHB(cart.subtotalSatang, { hideZeroSatang: true })}</span></div>
                <p className="sm ink-muted">{t.note}</p>
                <a className="mh-btn mh-btn--accent btn-block btn-link" href={to(lang, "/checkout")}>{t.checkout}</a>
              </div>
              <p className="sm ink-muted" style={{ textAlign: "center" }}><b>{u.cutoffBold}</b> {u.cutoffRest}</p>
            </aside>
          </div>
        )}
      </section>
    </>
  );
}
