import { CustomerSort } from "@maehai/api-client";
import { StatTile, StatusPill, formatTHB } from "@maehai/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { ErrorNotice } from "../components/Notice";
import { Options } from "../components/Options";
import { showDate, t } from "../i18n";
import { api, unwrap } from "../lib/api";
import { count } from "../lib/compare";
import { CUSTOMER_SORTS } from "../lib/options";
import { KEY } from "../lib/queries";
import { orderPill } from "../lib/status";

const PAGE = 25;
const baht = (n: number) => formatTHB(n, { hideZeroSatang: true });

/** Everybody who has paid for an order, by phone number. There are no customer accounts. */
export function Customers() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "", sort = (Object.values(CustomerSort) as string[]).includes(params.get("sort") ?? "") ? params.get("sort") as CustomerSort : CustomerSort.RECENT;
  const offset = Math.max(0, Number(params.get("from")) || 0);
  const [draft, setDraft] = useState(q);
  const set = (next: Record<string, string>) => setParams(Object.fromEntries(Object.entries({ q, sort, ...next }).filter(([, v]) => v)));
  const list = useQuery({ queryKey: [KEY.customers, q, sort, offset], placeholderData: keepPreviousData,
    queryFn: async () => unwrap(await api.GET("/api/admin/customers", { params: { query: { q, sort, limit: PAGE, offset } } })) });
  const total = list.data?.count ?? 0;
  return (
    <>
      <div className="page-head"><div><h1>{t("ลูกค้า")}</h1><p>{t("ทุกคนที่เคยชำระเงิน นับตามเบอร์โทร")}</p></div></div>
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); set({ q: draft.trim() }); }}>
        <div className="searchbox">
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input className="mh-input" aria-label={t("ค้นหาลูกค้า")} placeholder={t("ชื่อหรือเบอร์โทร")} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </div>
        <button className="mh-btn mh-btn--secondary mh-btn--sm">{t("ค้นหา")}</button>
        <select className="mh-select" style={{ width: "auto" }} aria-label={t("เรียงตาม")} value={sort} onChange={(e) => set({ sort: e.target.value })}><Options items={CUSTOMER_SORTS} /></select>
      </form>
      <ErrorNotice error={list.error} />
      <section className="apanel">
        {list.isLoading && <p className="ink-muted">{t("กำลังโหลด…")}</p>}
        {list.data?.items.length === 0 && <EmptyState title={q ? t("ไม่พบลูกค้าที่ค้นหา") : t("ยังไม่มีลูกค้าที่ชำระเงิน")} />}
        {!!list.data?.items.length && (
          <ul className="closed-days">{list.data.items.map((c) => (
            <li key={c.order}><div className="closed-days__row">
              <div className="grow"><Link className="bold" to={`/customers/${c.order}`}>{c.name}</Link><span className="closed-days__note"><span className="num">{c.phone}</span>{c.line_linked && " · LINE"} · {t("ซื้อล่าสุด {0}", showDate(c.last_at))}</span></div>
              <div style={{ textAlign: "right" }}><b className="num">{baht(c.spent_satang)}</b><span className="closed-days__note">{t("{0} ออเดอร์", count(c.orders))}</span></div>
            </div></li>
          ))}</ul>
        )}
        {total > PAGE && (
          <div className="pager"><span className="sm ink-muted">{offset + 1}–{Math.min(offset + PAGE, total)} / {count(total)}</span>
            <div className="mh-row" style={{ gap: 8 }}>
              <button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={offset === 0} onClick={() => set({ from: String(Math.max(0, offset - PAGE)) })}>{t("ก่อนหน้า")}</button>
              <button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={offset + PAGE >= total} onClick={() => set({ from: String(offset + PAGE) })}>{t("ถัดไป")}</button>
            </div></div>
        )}
      </section>
    </>
  );
}

export function CustomerPage() {
  const { number = "" } = useParams();
  const q = useQuery({ queryKey: [KEY.customers, "one", number], queryFn: async () => unwrap(await api.GET("/api/admin/customers/{number}", { params: { path: { number } } })) });
  const c = q.data;
  return (
    <>
      <nav className="crumbs" aria-label={t("ตำแหน่ง##crumbs")}><Link to="/customers">{t("ลูกค้า")}</Link><span aria-hidden="true">›</span><span>{c?.name}</span></nav>
      <ErrorNotice error={q.error} />
      {q.isLoading && <p className="ink-muted">{t("กำลังโหลด…")}</p>}
      {c && (
        <>
          <div className="page-head"><div><h1>{c.name}</h1><p><a className="num" href={`tel:${c.phone}`}>{c.phone}</a>{c.line_linked && ` · ${t("เชื่อม LINE แล้ว")}`}</p></div></div>
          <div className="tiles tiles--6">
            <StatTile label={t("ยอดซื้อรวม")} value={baht(c.spent_satang)} />
            <StatTile label={t("คำสั่งซื้อที่ชำระแล้ว")} value={count(c.orders)} note={t("เฉลี่ย {0}", baht(Math.round(c.spent_satang / c.orders / 100) * 100))} />
            <StatTile label={t("ซื้อล่าสุด")} value={showDate(c.last_at)} note={t("ครั้งแรก {0}", showDate(c.first_at))} />
          </div>
          <div className="cols" style={{ alignItems: "start" }}>
            <section className="apanel"><h2>{t("คำสั่งซื้อ")}</h2>
              <ul className="closed-days">{c.recent_orders.map((o) => (
                <li key={o.number}><div className="closed-days__row"><div className="grow"><Link className="mh-code" to={`/orders/${o.number}`}>{o.number}</Link><span className="closed-days__note">{showDate(o.created_at)}</span></div>
                  <StatusPill {...orderPill({ status: o.status, slip_to_check: false })} /><span className="num">{o.total_satang === null ? "—" : formatTHB(o.total_satang)}</span></div></li>
              ))}</ul>
            </section>
            <section className="apanel"><h2>{t("ซื้อบ่อย (ชิ้น)")}</h2>
              <ul className="closed-days">{c.favourites.map((f) => <li key={`${f.name}${f.size}`}><div className="closed-days__row"><span className="grow">{f.name} ({f.size})</span><b className="num">{count(f.quantity)}</b></div></li>)}</ul>
            </section>
          </div>
        </>
      )}
    </>
  );
}
