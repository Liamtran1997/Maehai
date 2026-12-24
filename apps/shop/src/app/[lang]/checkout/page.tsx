"use client";
import { asNotice, discountText } from "@maehai/api-client";
import { formatTHB } from "@maehai/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TrackOnMount } from "../../../components/Analytics";
import { orderAttribution } from "../../../lib/analytics";
import { PriceChanges } from "../../../components/PriceChanges";
import { ShopHeader } from "../../../components/ShopHeader";
import { api, errorText, type ShippingMethod } from "../../../lib/client-api";
import { useCart } from "../../../lib/cart";
import { to } from "../../../i18n";
import { useLang } from "../../../i18n/context";
import { ui } from "../../../i18n/ui";

const ORDERS_KEY = "maehai.orders.v1";
type AppliedCoupon = { code: string; label: string; discount: number; goodsTotal: number; shippingWaived: boolean };

export default function CheckoutPage() {
  const cart = useCart();
  const lang = useLang();
  const u = ui(lang);
  const t = u.checkout;
  const [methods, setMethods] = useState<ShippingMethod[]>([]);
  const [earliest, setEarliest] = useState("");
  const [method, setMethod] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const phoneRef = useRef<HTMLInputElement>(null);
  const couponRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const [m, s] = await Promise.all([api.GET("/api/shipping/methods"), api.GET("/api/shipping/schedule")]);
        if (!m.data || !s.data) throw new Error();
        setMethods(m.data);
        setMethod(m.data[0]?.code ?? "");
        setEarliest(s.data.earliest_date);
      } catch {
        setLoadError(true);
      }
    })();
  }, []);

  const chosen = methods.find((m) => m.code === method);
  const cartKey = cart.lines.map((l) => `${l.sku}:${l.quantity}:${l.unitPriceSatang}`).join(",");
  useEffect(() => { setCoupon(null); }, [cartKey, method]);   // a code is checked again when the cart or delivery changes

  async function applyCoupon(): Promise<AppliedCoupon | null> {
    const code = couponInput.trim();
    if (!code) return null;
    setCouponBusy(true); setCouponError(null);
    const res = await api.POST("/api/coupons/validate", {
      body: { code, items: cart.lines.map((l) => ({ sku: l.sku, quantity: l.quantity })), phone: phoneRef.current?.value ?? "", shipping_method: method },
    }).catch(() => null);
    setCouponBusy(false);
    if (!res?.data) {
      setCoupon(null); setCouponError(res ? errorText(res.error) : u.netError);
      return null;
    }
    const applied = { code: res.data.code, label: discountText(res.data.discount, lang), discount: res.data.discount_satang, goodsTotal: res.data.goods_total_satang, shippingWaived: res.data.shipping_waived };
    setCoupon(applied);
    return applied;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    // A code that was typed but not applied counts too. If it cannot be used, stop: nobody should pay full price by surprise.
    let code = coupon;
    if (!code && couponInput.trim()) {
      code = await applyCoupon();
      if (!code) {
        setBusy(false); setError(t.couponStop);
        couponRef.current?.focus();
        return;
      }
    }
    const res = await api.POST("/api/orders", {
      body: {
        items: cart.lines.map((l) => ({ sku: l.sku, quantity: l.quantity })),
        customer_name: str("name"), phone: str("phone"), shipping_method: method, requested_date: str("date"), note: str("note"),
        coupon_code: code?.code ?? "", expected_goods_satang: code?.goodsTotal ?? cart.subtotalSatang, accepted_terms: terms, ...orderAttribution(),
        address: { address_line: str("address_line"), subdistrict: str("subdistrict"), district: str("district"), province: str("province"), postal_code: str("postal_code") },
      },
    }).catch(() => null);
    setBusy(false);
    if (!res || !res.data) {
      setError(res ? errorText(res.error) : t.noShop);
      if (res && asNotice(res.error)?.code === "PRICE_CHANGED") void cart.refreshPrices();
      return;
    }
    try {
      const prev = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "[]") as { number: string; token: string }[];
      localStorage.setItem(ORDERS_KEY, JSON.stringify([{ number: res.data.number, token: res.data.token }, ...prev].slice(0, 20)));
    } catch {}
    cart.clear();
    window.location.href = to(lang, `/orders/${res.data.number}?t=${encodeURIComponent(res.data.token)}`);
  }

  if (cart.ready && cart.lines.length === 0) {
    return (
      <>
        <ShopHeader lang={lang} />
        <section className="sec sec--narrow" style={{ textAlign: "center" }}>
          <p className="ink-muted">{t.empty}</p>
          <div><a className="mh-btn mh-btn--accent btn-link" href={to(lang, "/products")}>{u.cartPage.choose}</a></div>
        </section>
      </>
    );
  }

  return (
    <>
      <ShopHeader lang={lang} />
      <TrackOnMount kind="checkout_start" data={{ value: cart.subtotalSatang }} />
      <ol className="progress" aria-label={t.steps}>
        <li className="done"><span className="dot">✓</span>{u.cart}</li><li className="bar" aria-hidden="true" />
        <li className="on"><span className="dot">2</span>{t.stepDelivery}</li><li className="bar" aria-hidden="true" />
        <li><span className="dot">3</span>{t.stepPay}</li>
      </ol>

      {loadError ? (
        <section className="sec sec--narrow"><div className="notice notice--warn"><p>{t.loadError}</p></div></section>
      ) : (
        <form className="sec sec--tight co-grid" style={{ gap: 20 }} onSubmit={onSubmit}>
          <div className="co-main">
          <fieldset className="panel" style={{ border: "1px solid var(--line)", margin: 0 }}>
            <legend className="bold" style={{ font: "600 18px/1.6 var(--font-sans)", padding: "0 4px" }}>{t.method}</legend>
            {methods.map((m) => (
              <label key={m.code} className={`deliv${m.code === method ? " deliv--on" : ""}`}>
                <input type="radio" name="method" value={m.code} checked={m.code === method} onChange={() => setMethod(m.code)} />
                <span><span className="bold" style={{ display: "block" }}>{m.name}</span><span className="sm ink-muted">{m.description} · {m.fee_is_quoted ? t.feeLater : t.noFee}</span></span>
              </label>
            ))}
          </fieldset>

          <div className="panel">
            <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.receiver}</h2>
            <div className="mh-field">
              <label className="mh-label" htmlFor="date">{t.date}</label>
              <input className="mh-input" id="date" name="date" type="date" required min={earliest} defaultValue={earliest} />
              <span className="mh-help">{t.dateHelp}</span>
            </div>
            <div className="mh-field"><label className="mh-label" htmlFor="name">{t.name}</label><input className="mh-input" id="name" name="name" required maxLength={120} autoComplete="name" /></div>
            <div className="mh-field"><label className="mh-label" htmlFor="phone">{t.phone}</label><input className="mh-input" id="phone" name="phone" required inputMode="tel" autoComplete="tel" placeholder="081-234-5678" ref={phoneRef} /></div>
            {chosen?.requires_address && (
              <>
                <div className="mh-field"><label className="mh-label" htmlFor="address_line">{t.address}</label><textarea className="mh-textarea" id="address_line" name="address_line" required maxLength={300} /></div>
                <div className="form-grid">
                  <div className="mh-field"><label className="mh-label" htmlFor="subdistrict">{t.subdistrict}</label><input className="mh-input" id="subdistrict" name="subdistrict" /></div>
                  <div className="mh-field"><label className="mh-label" htmlFor="district">{t.district}</label><input className="mh-input" id="district" name="district" /></div>
                  <div className="mh-field"><label className="mh-label" htmlFor="province">{t.province}</label><input className="mh-input" id="province" name="province" required /></div>
                  <div className="mh-field"><label className="mh-label" htmlFor="postal_code">{t.postal}</label><input className="mh-input" id="postal_code" name="postal_code" required inputMode="numeric" pattern="\d{5}" maxLength={5} title={t.postalHelp} /></div>
                </div>
              </>
            )}
            <div className="mh-field"><label className="mh-label" htmlFor="note">{t.note}</label><input className="mh-input" id="note" name="note" maxLength={300} /></div>
          </div>

          </div>

          <aside className="co-side">
          <div className="panel">
            <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.coupon}</h2>
            {coupon ? (
              <div className="notice notice--ok" role="status" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <p><b className="mh-code">{coupon.code}</b> {coupon.label}{coupon.shippingWaived ? "" : ` · ${t.couponOff(formatTHB(coupon.discount))}`}</p>
                <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { setCoupon(null); setCouponInput(""); }}>{t.remove}</button>
              </div>
            ) : (
              <div className="mh-field">
                <label className="mh-label" htmlFor="coupon">{t.couponAsk}</label>
                <div className="mh-row" style={{ gap: 8, flexWrap: "nowrap" }}>
                  <input className="mh-input" id="coupon" ref={couponRef} value={couponInput} autoCapitalize="characters" autoComplete="off" maxLength={24}
                    onChange={(e) => { setCouponInput(e.target.value); setCouponError(null); setError(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyCoupon(); } }} />
                  <button type="button" className="mh-btn mh-btn--secondary" disabled={couponBusy || !couponInput.trim()} onClick={() => void applyCoupon()}>{couponBusy ? t.checking : t.useCode}</button>
                </div>
                {couponError && <span className="mh-help" role="alert" style={{ color: "var(--danger)" }}>{couponError}</span>}
              </div>
            )}
          </div>

          <div className="panel">
            <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.summary}</h2>
            <PriceChanges />
            {cart.lines.map((l) => (
              <div key={l.sku} className="rowline"><span>{l.productName} ({l.variantLabel}) × {l.quantity}</span><span className="num">{formatTHB(l.unitPriceSatang * l.quantity, { hideZeroSatang: true })}</span></div>
            ))}
            <hr className="hr" />
            {coupon && <div className="rowline"><span>{t.couponLine(coupon.code)}</span><span className="num" style={{ color: "var(--band-red)" }}>−{formatTHB(coupon.discount)}</span></div>}
            <div className="rowline"><span>{t.fee}</span><span className="ink-muted">{coupon?.shippingWaived ? t.feeWaived : chosen?.fee_is_quoted ? t.feeQuoted : t.feeNone}</span></div>
            <div className="rowline"><span className="bold">{t.goods}</span><span className="mh-price num">{coupon ? formatTHB(coupon.goodsTotal) : formatTHB(cart.subtotalSatang, { hideZeroSatang: true })}</span></div>
          </div>

          <label className="mh-row" style={{ gap: 10, alignItems: "flex-start" }}>
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required style={{ width: 20, height: 20, marginTop: 2, accentColor: "var(--leaf)", flex: "none" }} />
            <span className="sm">{t.agree} <a href={to(lang, "/terms")} target="_blank" rel="noreferrer" className="bold">{u.terms}</a> {t.and} <a href={to(lang, "/privacy")} target="_blank" rel="noreferrer" className="bold">{u.privacy}</a> {t.agreeUse}{t.thaiOnly && <span className="ink-muted" style={{ display: "block", marginTop: 4 }}>{t.thaiOnly}</span>}</span>
          </label>
          {error && <div className="notice notice--warn" role="alert"><p>{error}</p></div>}
          <button className="mh-btn mh-btn--primary btn-block" type="submit" disabled={busy || !chosen || !terms}>{busy ? t.sending : t.confirm}</button>
          </aside>
        </form>
      )}
    </>
  );
}
