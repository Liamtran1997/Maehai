"use client";
import { asNotice, discountText } from "@maehai/api-client";
import { formatDate, formatDayRanges, formatTHB } from "@maehai/ui";
import { useCallback, useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { TrackOnMount } from "../../../components/Analytics";
import { orderAttribution } from "../../../lib/analytics";
import { AreaFields } from "../../../components/AreaFields";
import { MethodPicker } from "../../../components/MethodPicker";
import { PriceChanges } from "../../../components/PriceChanges";
import { ShopHeader } from "../../../components/ShopHeader";
import { BLANK, FIELD_ORDER, clearDraft, fieldOf, focusField, isThaiPhone, loadDraft, saveDraft, type Draft, type FieldErrors, type FieldName } from "../../../lib/checkout";
import { api, errorText, type MethodStock, type ShippingMethod } from "../../../lib/client-api";
import { useCart } from "../../../lib/cart";
import { rememberOrder } from "../../../lib/orders";
import { to } from "../../../i18n";
import { useLang } from "../../../i18n/context";
import { ui } from "../../../i18n/ui";

type AppliedCoupon = { code: string; label: string; discount: number; goodsTotal: number; shippingWaived: boolean };

export default function CheckoutPage() {
  const cart = useCart();
  const lang = useLang();
  const u = ui(lang);
  const t = u.checkout;
  const [methods, setMethods] = useState<ShippingMethod[]>([]);
  const [earliest, setEarliest] = useState("");
  const [form, setForm] = useState<Draft>(BLANK);
  const [restored, setRestored] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [closed, setClosed] = useState<string[]>([]);
  const [stock, setStock] = useState<MethodStock | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const couponRef = useRef<HTMLInputElement>(null);

  const patch = (part: Partial<Draft>) => {
    setForm((f) => ({ ...f, ...part })); setError(null);
    setErrors((e) => ({ ...e, ...Object.fromEntries(Object.entries(part).filter(([, v]) => v).map(([k]) => [k, undefined])) }));     // filled in: no longer wrong
  };
  const set = (k: keyof Draft, v: string) => { patch({ [k]: v }); setErrors((e) => ({ ...e, [k]: undefined })); };
  const method = form.method;
  const couponInput = form.coupon;

  useEffect(() => {
    const draft = loadDraft();                          // a reload, or a look at another page, must not lose what was typed
    setForm((f) => ({ ...f, ...draft }));
    setRestored(true);
    (async () => {
      try {
        const [m, s] = await Promise.all([api.GET("/api/shipping/methods"), api.GET("/api/shipping/schedule")]);
        if (!m.data || !s.data) throw new Error();
        setMethods(m.data);
        const all = m.data, first = s.data.earliest_date;
        setForm((f) => ({ ...f, method: all.some((x) => x.code === f.method) ? f.method : all[0]?.code ?? "", date: f.date >= first ? f.date : first }));
        setEarliest(first);
        setClosed(s.data.closed_dates);
      } catch {
        setLoadError(true);
      }
    })();
  }, []);

  useEffect(() => { if (restored) saveDraft(form); }, [form, restored]);

  const chosen = methods.find((m) => m.code === method);
  const cartKey = cart.lines.map((l) => `${l.sku}:${l.quantity}:${l.unitPriceSatang}`).join(",");
  useEffect(() => { setCoupon(null); }, [cartKey, method]);   // a code is checked again when the cart or delivery changes

  // What each branch has for this cart. Only a hint: if it cannot be loaded nothing is shown, and the API still decides.
  const itemsKey = cart.lines.map((l) => `${l.sku}:${l.quantity}`).join(",");
  const loadStock = useCallback(async (): Promise<MethodStock | null> => {
    if (!itemsKey) return null;
    const items = itemsKey.split(",").map((x) => { const at = x.lastIndexOf(":"); return { sku: x.slice(0, at), quantity: Number(x.slice(at + 1)) }; });
    const res = await api.POST("/api/shipping/stock", { body: { items } }).catch(() => null);
    const found = res?.data ? Object.fromEntries(res.data.map((m) => [m.code, m.short])) : null;
    setStock(found);
    return found;
  }, [itemsKey]);
  useEffect(() => { if (cart.ready) void loadStock(); }, [cart.ready, loadStock]);

  /** Says what is wrong at the field itself and takes the customer to the first one. */
  function showErrors(found: FieldErrors) {
    setErrors(found);
    const first = FIELD_ORDER.find((k) => found[k]);
    if (first) focusField(first);
  }

  function check(): FieldErrors {
    const e = t.errors, found: FieldErrors = {};
    if (!form.date) found.date = e.dateMissing;
    else if (earliest && form.date < earliest) found.date = e.dateSoon(formatDate(earliest, lang));
    else if (new Date(`${form.date}T00:00:00Z`).getUTCDay() === 0) found.date = e.dateSunday;
    else if (closed.includes(form.date)) found.date = e.dateClosed;
    if (!form.name.trim()) found.name = e.name;
    if (!isThaiPhone(form.phone)) found.phone = e.phone;
    if (chosen?.requires_address) {
      if (!form.address_line.trim()) found.address_line = e.address;
      const typing = form.unlisted === "1";
      if (!form.province.trim()) found.province = typing ? e.typed : e.province;
      if (!form.district.trim()) found.district = typing ? e.typed : e.district;
      if (!form.subdistrict.trim()) found.subdistrict = typing ? e.typed : e.subdistrict;
      if (!/^\d{5}$/.test(form.postal_code.trim())) found.postal_code = e.postal;
    }
    if (!terms) found.terms = e.terms;
    return found;
  }

  async function applyCoupon(): Promise<AppliedCoupon | null> {
    const code = couponInput.trim();
    if (!code) return null;
    setCouponBusy(true); setCouponError(null);
    const res = await api.POST("/api/coupons/validate", {
      body: { code, items: cart.lines.map((l) => ({ sku: l.sku, quantity: l.quantity })), phone: form.phone, shipping_method: method },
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
    const found = check();
    showErrors(found);
    if (Object.keys(found).length) return;
    const str = (k: keyof Draft) => form[k].trim();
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
        address: { address_line: str("address_line"), subdistrict: str("subdistrict"), district: str("district"), province: str("province"), postal_code: str("postal_code"), unlisted: form.unlisted === "1" },
      },
    }).catch(() => null);
    setBusy(false);
    if (!res || !res.data) {
      const notice = res ? asNotice(res.error) : null;
      const field = fieldOf(notice);
      if (field) showErrors({ [field]: errorText(res!.error) });
      else setError(res ? errorText(res.error) : t.noShop);
      if (field === "method") void loadStock();         // someone else took it: show every branch as it is now
      if (notice?.code === "PRICE_CHANGED") void cart.refreshPrices();
      return;
    }
    rememberOrder(res.data);
    clearDraft();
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

  const wrong = (k: FieldName) => (errors[k] ? { "aria-invalid": true, "aria-describedby": `${k}-error` } : {});
  const message = (k: FieldName) => errors[k] && <span className="mh-help" id={`${k}-error`} role="alert" style={{ color: "var(--danger)" }}>{errors[k]}</span>;
  const field = (k: keyof Draft, text: string, props: InputHTMLAttributes<HTMLInputElement> = {}, help?: string) => (
    <div className={`mh-field${errors[k] ? " mh-field--error" : ""}`}>
      <label className="mh-label" htmlFor={k}>{text}</label>
      <input className="mh-input" id={k} name={k} value={form[k]} onChange={(e) => set(k, e.target.value)} {...props} {...wrong(k)} />
      {message(k) || (help && <span className="mh-help">{help}</span>)}
    </div>
  );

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
        <form className="sec sec--tight co-grid" style={{ gap: 20 }} onSubmit={onSubmit} noValidate>
          <div className="co-main">
          <MethodPicker methods={methods} stock={stock} lines={cart.lines} value={method} onChange={(code) => set("method", code)} error={errors.method} />

          <div className="panel">
            <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.receiver}</h2>
            {field("date", t.date, { type: "date", min: earliest }, closed.length ? `${t.dateHelp} ${t.closedOn(formatDayRanges(closed, lang))}` : t.dateHelp)}
            {field("name", t.name, { maxLength: 120, autoComplete: "name" })}
            {field("phone", t.phone, { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "081-234-5678" })}
            {chosen?.requires_address && (
              <>
                <div className={`mh-field${errors.address_line ? " mh-field--error" : ""}`}>
                  <label className="mh-label" htmlFor="address_line">{t.address}</label>
                  <textarea className="mh-textarea" id="address_line" name="address_line" maxLength={300} autoComplete="street-address" value={form.address_line} onChange={(e) => set("address_line", e.target.value)} {...wrong("address_line")} />
                  {message("address_line")}
                </div>
                <AreaFields form={form} errors={errors} onChange={patch} />
              </>
            )}
            {field("note", t.note, { maxLength: 300 })}
          </div>

          </div>

          <aside className="co-side">
          <div className="panel">
            <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.coupon}</h2>
            {coupon ? (
              <div className="notice notice--ok" role="status" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <p><b className="mh-code">{coupon.code}</b> {coupon.label}{coupon.shippingWaived ? "" : ` · ${t.couponOff(formatTHB(coupon.discount))}`}</p>
                <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { setCoupon(null); set("coupon", ""); }}>{t.remove}</button>
              </div>
            ) : (
              <div className="mh-field">
                <label className="mh-label" htmlFor="coupon">{t.couponAsk}</label>
                <div className="mh-row" style={{ gap: 8, flexWrap: "nowrap" }}>
                  <input className="mh-input" id="coupon" ref={couponRef} value={couponInput} autoCapitalize="characters" autoComplete="off" maxLength={24}
                    onChange={(e) => { set("coupon", e.target.value); setCouponError(null); }}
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

          <label className="mh-row" style={{ gap: 10, alignItems: "flex-start", flexWrap: "nowrap" }}>
            <input id="terms" type="checkbox" checked={terms} onChange={(e) => { setTerms(e.target.checked); setErrors((x) => ({ ...x, terms: undefined })); }} {...wrong("terms")} style={{ width: 20, height: 20, marginTop: 2, accentColor: "var(--leaf)", flex: "none" }} />
            <span className="sm">{t.agree} <a href={to(lang, "/terms")} target="_blank" rel="noreferrer" className="bold">{u.terms}</a> {t.and} <a href={to(lang, "/privacy")} target="_blank" rel="noreferrer" className="bold">{u.privacy}</a> {t.agreeUse}{t.thaiOnly && <span className="ink-muted" style={{ display: "block", marginTop: 4 }}>{t.thaiOnly}</span>}</span>
          </label>
          {message("terms")}
          {error && <div className="notice notice--warn" role="alert"><p>{error}</p></div>}
          <button className="mh-btn mh-btn--primary btn-block" type="submit" disabled={busy || !chosen}>{busy ? t.sending : t.confirm}</button>
          </aside>
        </form>
      )}
    </>
  );
}
