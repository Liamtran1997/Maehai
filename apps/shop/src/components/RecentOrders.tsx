"use client";
import { formatDate, formatTHB } from "@maehai/ui";
import { useEffect, useState } from "react";
import { to } from "../i18n";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { api, type Order } from "../lib/client-api";
import { dropOrder, forgetOrders, savedOrders } from "../lib/orders";
import { OrderPill, mayReorder } from "./OrderPill";
import { Reorder } from "./Reorder";

const SHOWN = 5;

/** The last orders of this device, as they stand now, so nobody has to type an order number they just got. */
export function RecentOrders() {
  const lang = useLang();
  const t = ui(lang).recent;
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    let gone = false;
    void Promise.all(savedOrders().slice(0, SHOWN).map(async ({ number, token }) => {
      const res = await api.GET("/api/orders/{number}", { params: { path: { number }, query: { token } } }).catch(() => null);
      if (res?.response.status === 404 || res?.data?.forgotten) dropOrder(number);     // asking for it again would never help
      return res?.data && !res.data.forgotten ? res.data : null;
    })).then((list) => { if (!gone) setOrders(list.filter((o) => o !== null)); });
    return () => { gone = true; };
  }, []);
  if (!orders.length) return null;
  return (
    <section className="sec sec--tight sec--narrow recent" aria-labelledby="recent-h">
      <h2 id="recent-h">{t.title}</h2>
      {orders.map((o) => (
        <article key={o.number} className="panel">
          <div className="rowline"><a className="mh-code" href={to(lang, `/orders/${o.number}?t=${encodeURIComponent(o.token)}`)}>{o.number}</a><OrderPill order={o} /></div>
          <p className="sm">{o.items.map((i) => `${i.product_name} (${i.variant_label}) × ${i.quantity}`).join(", ")}</p>
          <p className="sm ink-muted">{ui(lang).order.date(formatDate(o.requested_date, lang))}{o.total_satang !== null && ` · ${formatTHB(o.total_satang)}`}</p>
          <div className="recent__do">
            <a className="mh-btn mh-btn--primary btn-link" href={to(lang, `/orders/${o.number}?t=${encodeURIComponent(o.token)}`)}>{t.open}</a>
            {mayReorder(o) && <Reorder items={o.items} />}
          </div>
        </article>
      ))}
      <p className="xs ink-muted">{t.where} <button type="button" className="linklike" onClick={() => { forgetOrders(); setOrders([]); }}>{t.forget}</button></p>
    </section>
  );
}
