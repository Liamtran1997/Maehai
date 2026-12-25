"use client";
import { AccountStatus, OrderEventKind, OrderStatus, PaymentMethod, PaymentStatus, label, orderEventText } from "@maehai/api-client";
import { formatClock, formatDate, formatDateTime, formatTHB } from "@maehai/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { to } from "../i18n";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { OrderPill, isChecking, mayReorder } from "./OrderPill";
import { PayQr } from "./PayQr";
import { Reorder } from "./Reorder";
import { API_URL, LANG_HEADERS, api, errorText, type Order, type Payment } from "../lib/client-api";

const POLL_STATUSES = new Set<string>([OrderStatus.PENDING_QUOTE, OrderStatus.WAITING_PAYMENT]);

function useCountdown(iso?: string | null) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!iso) return setLeft(null);
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [iso]);
  return left;
}

export function OrderView({ number, token }: { number: string; token: string }) {
  const lang = useLang();
  const u = ui(lang);
  const t = u.order;
  const [order, setOrder] = useState<Order | null>(null);
  const [missing, setMissing] = useState(false);
  const [netError, setNetError] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.GET("/api/orders/{number}", { params: { path: { number }, query: { token } } });
      if (res.response.status === 404) return setMissing(true);
      if (res.data) { setOrder(res.data); setNetError(false); }
    } catch { setNetError(true); }
  }, [number, token]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!order || order.status === OrderStatus.CANCELLED && order.payment?.status !== PaymentStatus.SLIP_SUBMITTED || order.status === OrderStatus.DONE) return;
    // Money is quick; after that the shop is packing, and once a minute is enough to say that it is ready.
    const quick = POLL_STATUSES.has(order.status) || order.payment?.status === PaymentStatus.SLIP_SUBMITTED;
    const id = setInterval(load, quick ? 5000 : 60_000);
    const back = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", back); };
  }, [order, load]);

  if (missing) {
    return (
      <section className="sec sec--narrow"><div className="notice notice--warn"><p>{t.missing} <a href={to(lang, "/track")} className="bold">{t.missingLink}</a></p></div></section>
    );
  }
  if (!order) return <section className="sec sec--narrow"><p className="ink-muted" aria-live="polite">{netError ? t.retrying : t.loading}</p></section>;

  const checking = isChecking(order);

  return (
    <section className="sec sec--tight order-grid" style={{ gap: 20 }}>
      <div className="order-main">
      <div className="panel">
        <div className="rowline"><span className="mh-code">{order.number}</span><OrderPill order={order} /></div>
        <p className="sm ink-muted">{checking ? t.checkingSlip : label("OrderStatus", order.status, lang)} · {t.date(formatDate(order.requested_date, lang))} · {order.shipping_method.name}</p>
      </div>

      {order.status === OrderStatus.PENDING_QUOTE && (
        <div className="notice notice--info" role="status"><p>{t.quoting}</p></div>
      )}
      {order.status === OrderStatus.WAITING_PAYMENT && (order.needs_terms ? <TermsPanel order={order} onAccepted={setOrder} /> : <PayPanel order={order} onChange={load} />)}
      {order.status === OrderStatus.READY && (
        <div className="notice notice--ok" role="status"><p><b>{t.ready}</b> {t.readyBody(order.shipping_method.name, order.number)}</p></div>
      )}
      {order.status === OrderStatus.CANCELLED && (order.refund
        ? <div className="notice notice--ok"><p>{t.refunded(formatTHB(order.refund.amount_satang), formatDate(order.refund.paid_on, lang))}</p></div>
        : <div className="notice notice--warn"><p>{t.cancelled}</p></div>)}
      {order.status === OrderStatus.CANCELLED && <LateSlip order={order} onChange={load} />}
      {order.status !== OrderStatus.DONE && order.status !== OrderStatus.CANCELLED && (order.line_linked ? (
        <div className="notice notice--ok"><p>{t.lineOn}</p></div>
      ) : order.line_link_url && (
        <div className="panel">
          <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.lineTitle}</h2>
          <p className="sm ink-muted">{t.lineBody}</p>
          <a className="mh-btn mh-btn--primary btn-link" href={order.line_link_url} target="_blank" rel="noreferrer">{t.lineButton}</a>
        </div>
      ))}
      {order.tracking_ref && <div className="panel"><p className="sm ink-muted">{t.trackingRef}</p><p className="mh-code">{order.tracking_ref}</p></div>}
      </div>

      <aside className="order-side">
      <div className="panel">
        <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.items}</h2>
        {order.items.map((i) => (
          <div key={i.sku} className="rowline"><span>{i.product_name} ({i.variant_label}) × {i.quantity}</span><span className="num">{formatTHB(i.line_total_satang)}</span></div>
        ))}
        <hr className="hr" />
        <div className="rowline"><span className="ink-muted">{t.goods}</span><span className="num">{formatTHB(order.subtotal_satang)}</span></div>
        {order.coupon_discount_satang > 0 && <div className="rowline"><span className="ink-muted">{t.code} <span className="mh-code">{order.coupon_code}</span></span><span className="num" style={{ color: "var(--band-red)" }}>−{formatTHB(order.coupon_discount_satang)}</span></div>}
        {order.discount_satang > 0 && <div className="rowline"><span className="ink-muted">{t.promo}</span><span className="num" style={{ color: "var(--band-red)" }}>−{formatTHB(order.discount_satang)}</span></div>}
        <div className="rowline"><span className="ink-muted">{t.fee}</span><span className="num">{order.shipping_fee_satang === null ? t.feeWaiting : formatTHB(order.shipping_fee_satang)}</span></div>
        <div className="rowline"><span className="bold">{t.total}</span><span className="mh-price num">{order.total_satang === null ? "—" : formatTHB(order.total_satang)}</span></div>
        {mayReorder(order) && <Reorder items={order.items} />}
      </div>

      <div className="panel">
        <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{t.progress}</h2>
        <ol className="tl">
          {order.events.map((e, i) => (
            <li key={i} className={i === order.events.length - 1 ? "now" : "done"}>
              <span className="pt">{i === order.events.length - 1 ? "" : "✓"}</span>
              <div><h3>{e.kind === OrderEventKind.CREATED ? t.created : orderEventText(e, lang)}</h3><p className="xs ink-muted">{formatDateTime(e.created_at, lang)}</p></div>
            </li>
          ))}
        </ol>
      </div>
      {order.receipt && <div className="panel"><a className="mh-btn mh-btn--secondary btn-link" href={to(lang, `/orders/${number}/receipt?t=${encodeURIComponent(token)}`)}>{u.receipt.open}</a></div>}
      <div className="panel"><p className="sm ink-muted">{t.questions}</p></div>
      {order.status !== OrderStatus.WAITING_PAYMENT && order.status !== OrderStatus.CANCELLED && <LateSlip order={order} onChange={load} />}
      </aside>
    </section>
  );
}

/** An order the shop placed for the customer: they agree to the terms themselves, and only then see how to pay. */
function TermsPanel({ order, onAccepted }: { order: Order; onAccepted: (o: Order) => void }) {
  const lang = useLang();
  const u = ui(lang);
  const c = u.checkout;
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function accept() {
    setBusy(true); setError(null);
    const res = await api.POST("/api/orders/{number}/accept-terms", { params: { path: { number: order.number }, query: { token: order.token } } }).catch(() => null);
    setBusy(false);
    if (res?.data) onAccepted(res.data); else setError(res ? errorText(res.error) : u.netError);
  }
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void accept(); }}>
      <h2 style={{ font: "600 18px/1.6 var(--font-sans)" }}>{u.order.termsTitle}</h2>
      <p className="sm ink-muted">{u.order.termsBody}</p>
      <label className="mh-row" style={{ gap: 10, alignItems: "flex-start", flexWrap: "nowrap" }}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required style={{ width: 20, height: 20, marginTop: 2, accentColor: "var(--leaf)", flex: "none" }} />
        <span className="sm">{c.agree} <a href={to(lang, "/terms")} target="_blank" rel="noreferrer" className="bold">{u.terms}</a> {c.and} <a href={to(lang, "/privacy")} target="_blank" rel="noreferrer" className="bold">{u.privacy}</a> {c.agreeUse}{c.thaiOnly && <span className="ink-muted" style={{ display: "block", marginTop: 4 }}>{c.thaiOnly}</span>}</span>
      </label>
      {error && <div className="notice notice--warn" role="alert"><p>{error}</p></div>}
      <button className="mh-btn mh-btn--primary" type="submit" disabled={busy || !agreed}>{busy ? u.pay.sending : u.order.termsButton}</button>
    </form>
  );
}

function PayPanel({ order, onChange }: { order: Order; onChange: () => void | Promise<void> }) {
  const lang = useLang();
  const u = ui(lang);
  const t = u.pay;
  const [payment, setPayment] = useState<Payment | null>(order.payment ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const qrLeft = useCountdown(payment?.status === PaymentStatus.PENDING ? payment.expires_at : null);
  const holdLeft = useCountdown(order.held_until);
  const over = holdLeft === 0;                         // the order is about to be cancelled: no more QR for it
  const left = qrLeft === null ? null : Math.min(qrLeft, holdLeft ?? qrLeft);

  // The shop can refuse a slip or change the total while this page is open.
  useEffect(() => { if (order.payment) setPayment(order.payment); }, [order.payment?.id, order.payment?.status, order.payment?.qr_payload]); // eslint-disable-line react-hooks/exhaustive-deps

  const offered = order.pay_methods;
  // The way to pay on screen. TrueMoney is only started by its button: looking at it must not end the QR.
  const [method, setMethod] = useState<string>(order.payment?.method === PaymentMethod.TRUEMONEY && order.payment.status !== PaymentStatus.EXPIRED ? PaymentMethod.TRUEMONEY
    : offered.includes(PaymentMethod.PROMPTPAY) || !offered.includes(PaymentMethod.TRUEMONEY) ? PaymentMethod.PROMPTPAY : PaymentMethod.TRUEMONEY);

  const charge = useCallback(async (by: PaymentMethod = PaymentMethod.PROMPTPAY) => {
    setBusy(true); setError(null);
    const res = await api.POST("/api/payments/{number}/charge", { params: { path: { number: order.number }, query: { token: order.token, method: by } } }).catch(() => null);
    setBusy(false);
    if (res?.data) { setPayment(res.data); return res.data; }
    setError(res ? errorText(res.error) : u.netError);
    if (res) void onChange();                          // it may turn out to be paid already
    return null;
  }, [order.number, order.token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (method === PaymentMethod.PROMPTPAY && offered.length > 0 && (!payment || (payment.status === PaymentStatus.PENDING && !payment.qr_payload))) void charge();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const failedOnline = payment?.method === PaymentMethod.TRUEMONEY && payment.status === PaymentStatus.FAILED;
  const expired = failedOnline || payment?.status === PaymentStatus.EXPIRED || (payment?.status === PaymentStatus.PENDING && left === 0);
  const needsNew = expired || payment?.status === PaymentStatus.REJECTED;
  const short = payment?.status === PaymentStatus.SHORT;
  const missing = short ? payment.amount_satang - (payment.received_satang ?? 0) : 0;
  const due = short ? missing : payment?.amount_satang ?? order.total_satang ?? 0;
  // The account of the QR on screen was replaced while the customer was looking at it: show the new one by itself.
  const moved = order.other_qrs.length > 0 && !short;
  const noQr = short && !payment.qr_payload;          // the rest goes into an account that was replaced: talk to the shop
  const replaced = payment?.status === PaymentStatus.EXPIRED && payment.account != null && payment.account.status !== AccountStatus.ACTIVE;
  // Then load the order at once: until it lists the earlier QR, a slip for it could not say so.
  useEffect(() => { if (replaced && !over) void charge().then(onChange); }, [replaced, over, charge, onChange]);

  const mm = left === null ? "" : `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;

  // Back from TrueMoney, or still there: keep asking, because the message from TrueMoney can get lost.
  const inApp = payment?.method === PaymentMethod.TRUEMONEY && payment.status === PaymentStatus.PENDING;
  useEffect(() => {
    if (!inApp) return;
    const ask = async () => {
      const res = await api.POST("/api/payments/{number}/check", { params: { path: { number: order.number }, query: { token: order.token } } }).catch(() => null);
      if (res?.data && res.data.status !== PaymentStatus.PENDING) { setPayment(res.data); void onChange(); }
    };
    void ask();
    const id = setInterval(ask, 5000);
    return () => clearInterval(id);
  }, [inApp, order.number, order.token, onChange]);

  // Started in another tab: this one has no QR any more, so it shows the same thing.
  useEffect(() => { if (inApp) setMethod(PaymentMethod.TRUEMONEY); }, [inApp]);

  function choose(by: PaymentMethod) {
    setMethod(by); setError(null);
    if (by === PaymentMethod.PROMPTPAY && payment?.method !== PaymentMethod.PROMPTPAY) void charge(by);
  }
  async function openTrueMoney() {
    const p = inApp && payment.pay_url ? payment : await charge(PaymentMethod.TRUEMONEY);
    if (p?.pay_url) window.location.href = p.pay_url;
  }

  if (payment?.status === PaymentStatus.SLIP_SUBMITTED) {
    return <div className="notice notice--info" role="status"><p>{t.received}</p></div>;
  }

  const chooser = offered.length > 1 && !short && !over && (
    <fieldset className="pay-methods">
      <legend className="mh-label">{t.chooseMethod}</legend>
      <div className="kinds">
        {[PaymentMethod.PROMPTPAY, PaymentMethod.TRUEMONEY].filter((m) => offered.includes(m)).map((m) => (
          <label key={m} className={`kind${m === method ? " kind--on" : ""}`}><input type="radio" name="pay-method" value={m} checked={m === method} disabled={busy} onChange={() => choose(m)} /><span>{label("PaymentMethod", m, lang)}</span></label>
        ))}
      </div>
    </fieldset>
  );

  if (method === PaymentMethod.TRUEMONEY && !short) {
    return (
      <div className="mh-pay" style={{ maxWidth: "none" }}>
        {chooser}
        {over ? <div className="notice notice--warn" role="status"><p>{t.heldOverOnline}</p></div> : (
          <>
            {payment?.status === PaymentStatus.FAILED && <div className="notice notice--warn" role="status"><p>{label("GatewayFailure", payment.failure || "other", lang)} {t.tryAgain}</p></div>}
            <div><p className="sm ink-muted">{t.amount}</p><p className="mh-pay__amount">{formatTHB(order.total_satang ?? 0)}</p></div>
            {inApp && <div className="notice notice--info" role="status"><p>{t.waitingTrueMoney}</p></div>}
            {error && <div className="notice notice--warn" role="alert"><p>{error}</p></div>}
            <button className="mh-btn mh-btn--primary" type="button" disabled={busy || !(inApp || offered.includes(PaymentMethod.TRUEMONEY))} onClick={() => void openTrueMoney()}>{busy ? t.opening : inApp ? t.backToTrueMoney : t.openTrueMoney}</button>
            <p className="sm ink-muted">{t.trueMoneyHelp}</p>
            {order.held_until && <div className="notice notice--info"><p>{t.heldOnline(formatClock(order.held_until, lang))}</p></div>}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="mh-pay" style={{ maxWidth: "none" }}>
      {chooser}
      {offered.length === 0 && !short && !over && !payment?.qr_payload && <div className="notice notice--warn" role="status"><p>{t.noMethods}</p></div>}
      {moved && !over && <div className="notice notice--warn" role="status"><p>{t.moved}</p></div>}
      {short && <div className="notice notice--warn" role="status"><p>{t.short(formatTHB(payment.received_satang ?? 0), formatTHB(missing))}{!payment.qr_payload && ` ${t.shortNoQr}`}</p></div>}
      <div className="mh-pay__bar"><span>{t.title}</span>{mm && !expired && <span className="num" style={{ color: "var(--warning)" }}>{t.left(mm)}</span>}</div>
      {payment?.status === PaymentStatus.REJECTED && <div className="notice notice--warn"><p>{t.rejected} {payment.reject_reason || t.rejectedHelp}</p></div>}
      {over ? (
        <div className="notice notice--warn" role="status"><p>{t.heldOver}</p></div>
      ) : payment?.qr_payload && !needsNew ? (
        <PayQr payload={payment.qr_payload} amount={formatTHB(due)} number={order.number} holder={payment.account?.account_name ?? ""}
          until={short ? order.held_until : payment.expires_at} />
      ) : short || offered.length === 0 ? null : !needsNew ? (
        <div className="mh-pay__qr" style={{ width: 240, maxWidth: "100%", marginInline: "auto" }}>{t.making}</div>
      ) : expired && (
        <div className="mh-pay__qr" style={{ width: 240, maxWidth: "100%", marginInline: "auto" }}>{t.expired}</div>
      )}
      <div><p className="sm ink-muted">{t.amount}</p><p className="mh-pay__amount">{formatTHB(due)}</p>
        {payment?.account?.account_name && !needsNew && !over && !noQr && <p className="sm">{t.holder} <b>{payment.account.account_name}</b></p>}</div>
      {!over && !noQr && (needsNew ? (
        <button className="mh-btn mh-btn--primary" type="button" onClick={() => void charge()} disabled={busy}>{t.newQr}</button>
      ) : (
        <>
          <p className="sm ink-muted">{t.scan}</p>
          <div>
            <p className="mh-label" style={{ textAlign: "left" }}>{t.stepsTitle}</p>
            <ol className="pay-steps">{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            <p className="xs ink-muted" style={{ textAlign: "left", marginTop: 4 }}>{t.saveHelp}</p>
          </div>
        </>
      ))}
      {!over && !noQr && order.held_until && <div className="notice notice--info"><p>{t.held(formatClock(order.held_until, lang))}</p></div>}

      {error && <div className="notice notice--warn" role="alert"><p>{error}</p></div>}
      <hr className="hr" />
      <SlipForm order={order} current={payment?.method === PaymentMethod.PROMPTPAY ? payment : null} onSent={async (p) => { setPayment(p); await onChange(); }} />
    </div>
  );
}

const accountText = (a: Payment["account"]) => (a ? `${a.bank || "PromptPay"} ··${a.last4}` : "PromptPay");

/** Sends the slip together with the QR it is for. When the shop has changed its account the customer may have paid the
 * earlier QR, and only they know: the slip has to say so, or the shop looks for the money in the wrong bank. */
function SlipForm({ order, current, onSent }: { order: Order; current: Payment | null; onSent: (p: Payment) => void | Promise<void> }) {
  const u = ui(useLang());
  const t = u.pay;
  const [paidId, setPaidId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // What is still missing belongs to the attempt it is missing from.
  const others = current?.status === PaymentStatus.SHORT ? [] : order.other_qrs;

  async function send() {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError(t.choose);
    if (others.length > 0 && paidId === null) return setError(t.whichQrMissing);
    setBusy(true); setError(null);
    const fd = new FormData();
    fd.append("slip", file);
    const id = paidId ?? current?.id;
    if (id) fd.append("payment_id", String(id));
    try {
      const r = await fetch(`${API_URL}/api/payments/${order.number}/slip?token=${encodeURIComponent(order.token)}`, { method: "POST", body: fd, headers: LANG_HEADERS() });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) setError(errorText(body)); else await onSent(body);
    } catch { setError(u.netError); }
    setBusy(false);
  }

  return (
    <>
      {others.length > 0 && (
        <fieldset className="which-qr">
          <legend className="mh-label">{t.whichQr}</legend>
          {current && <label><input type="radio" name="paid-qr" checked={paidId === current.id} onChange={() => { setPaidId(current.id); setError(null); }} /> {t.thisQr} · {accountText(current.account)}</label>}
          {others.map((q) => <label key={q.id}><input type="radio" name="paid-qr" checked={paidId === q.id} onChange={() => { setPaidId(q.id); setError(null); }} /> {t.oldQr} · {accountText(q.account)}</label>)}
        </fieldset>
      )}
      <div className="mh-field" style={{ textAlign: "left" }}>
        <label className="mh-label" htmlFor="slip">{t.attach}</label>
        <input className="mh-input" style={{ paddingTop: 8 }} id="slip" type="file" accept="image/jpeg,image/png,image/webp" ref={fileRef} />
        <span className="mh-help">{t.files}</span>
      </div>
      {error && <div className="notice notice--warn" role="alert"><p>{error}</p></div>}
      <button className="mh-btn mh-btn--secondary" type="button" onClick={() => void send()} disabled={busy}>{busy ? t.sending : t.send}</button>
    </>
  );
}

/** Money that was sent although the order no longer waits for it. The shop has to know, or it cannot send it back. */
function LateSlip({ order, onChange }: { order: Order; onChange: () => void | Promise<void> }) {
  const t = ui(useLang()).pay;
  const p = order.payment ?? null;
  if (p?.status === PaymentStatus.SLIP_SUBMITTED) return <div className="notice notice--info" role="status"><p>{t.lateReceived}</p></div>;
  if (p?.status === PaymentStatus.SURPLUS && !order.refund) return <div className="notice notice--info" role="status"><p>{t.lateConfirmed(formatTHB(p.received_satang ?? p.amount_satang))}</p></div>;
  const cancelled = order.status === OrderStatus.CANCELLED;
  const paidThis = p && p.method === PaymentMethod.PROMPTPAY && (p.status === PaymentStatus.EXPIRED || p.status === PaymentStatus.REJECTED);
  if (!(cancelled && paidThis) && order.other_qrs.length === 0) return null;
  return (
    <details className="panel late-slip">
      <summary className="bold">{cancelled ? t.lateTitle : t.lateTwice}</summary>
      <p className="sm ink-muted">{t.lateBody}</p>
      <SlipForm order={order} current={paidThis ? p : null} onSent={onChange} />
    </details>
  );
}
