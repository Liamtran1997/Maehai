"use client";
import { label } from "@maehai/api-client";
import { formatDateTime, formatTHB } from "@maehai/ui";
import { useEffect, useState } from "react";
import { to } from "../i18n";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { api, type Order } from "../lib/client-api";

/** One sheet to print or save as PDF. Only for an order that is paid and stands. */
export function Receipt({ number, token }: { number: string; token: string }) {
  const lang = useLang();
  const u = ui(lang), t = u.receipt, o = u.order;
  const [order, setOrder] = useState<Order | null | undefined>();
  useEffect(() => {
    api.GET("/api/orders/{number}", { params: { path: { number }, query: { token } } }).then((r) => setOrder(r.data ?? null), () => setOrder(null));
  }, [number, token]);

  const back = <a className="no-print" href={to(lang, `/orders/${number}?t=${encodeURIComponent(token)}`)}>{t.back}</a>;
  if (order === undefined) return <section className="sec sec--narrow"><p className="ink-muted" aria-live="polite">{o.loading}</p></section>;
  const r = order?.receipt;
  if (!order || !r) return <section className="sec sec--narrow"><div className="notice notice--warn"><p>{t.none}</p></div>{back}</section>;
  const line = (name: string, value: string, strong = false) => <div className="rowline"><span className={strong ? "bold" : "ink-muted"}>{name}</span><span className={`num${strong ? " bold" : ""}`}>{value}</span></div>;
  const address = [order.address_line, order.subdistrict, order.district, order.province, order.postal_code].filter(Boolean).join(" ");

  return (
    <section className="sec sec--narrow">
      <div className="mh-row no-print" style={{ justifyContent: "space-between" }}>{back}<button type="button" className="mh-btn mh-btn--primary mh-btn--sm" onClick={() => window.print()}>{t.print}</button></div>
      <article className="panel receipt">
        <header className="receipt__head">
          <div><p className="bold">{r.seller_name}</p><p className="sm">{r.seller_address}</p><p className="sm">{t.taxId} <span className="num">{r.seller_tax_id}</span></p></div>
          <div><h1>{t.title}</h1><p className="mh-code">{order.number}</p><p className="sm">{formatDateTime(r.paid_at, lang)}</p></div>
        </header>
        <p className="sm">{t.customer} {order.customer_name}{address && <><br />{address}</>}</p>
        <table className="receipt__items">
          <thead><tr><th>{t.item}</th><th className="r">{t.quantity}</th><th className="r">{t.price}</th><th className="r">{t.amount}</th></tr></thead>
          <tbody>{order.items.map((i) => <tr key={i.sku}><td>{i.product_name} ({i.variant_label})</td><td className="r">{i.quantity}</td><td className="r">{formatTHB(i.unit_price_satang)}</td><td className="r">{formatTHB(i.line_total_satang)}</td></tr>)}</tbody>
        </table>
        {line(o.goods, formatTHB(order.subtotal_satang))}
        {order.coupon_discount_satang > 0 && line(`${o.code} ${order.coupon_code}`, `−${formatTHB(order.coupon_discount_satang)}`)}
        {line(o.fee, formatTHB(order.shipping_fee_satang ?? 0))}
        {order.vat_satang > 0 && line(t.vat, formatTHB(order.vat_satang))}
        {line(o.total, formatTHB(r.paid_satang), true)}
        <p className="sm">{t.paidBy(label("PaymentMethod", r.method, lang))}</p>
        <p className="xs ink-muted">{t.notTax}</p>
      </article>
    </section>
  );
}
