import { OrderChannel, OrderStatus, Perm } from "@maehai/api-client";
import { StatusPill, formatTHB } from "@maehai/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CHANNELS } from "../lib/options";
import { Options } from "../components/Options";
import { KEY } from "../lib/queries";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap } from "../lib/api";
import { useAuth } from "../lib/auth";
import { setSound, useSound } from "../lib/chime";
import { SLIP_TAB, STATUS_TABS, orderPill } from "../lib/status";
import { showDate, t, label } from "../i18n";

const PAGE = 25;

export function Orders() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const q = params.get("q") ?? "";
  const channel = params.get("channel") ?? "";
  const refundDue = params.get("refund") === "due";
  const { can } = useAuth();
  const sound = useSound();
  const [offset, setOffset] = useState(0);
  const [draft, setDraft] = useState(q);

  const set = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) v ? p.set(k, v) : p.delete(k);
    setParams(p); setOffset(0);
  };

  // An order whose slip has arrived is no longer waiting for the customer, so it is only under its own tab.
  const filter = status === SLIP_TAB ? { slip: true } : status === OrderStatus.WAITING_PAYMENT ? { status, slip: false } : { status: status || undefined };
  const list = useQuery({
    queryKey: [KEY.orders, status, q, channel, refundDue, offset], placeholderData: (prev) => prev, refetchInterval: 30_000,
    queryFn: async () => unwrap(await api.GET("/api/admin/orders", { params: { query: { ...filter, q: q || undefined, channel: channel || undefined, refund_due: refundDue || undefined, limit: PAGE, offset } } })),
  });
  const total = list.data?.count ?? 0;

  return (
    <>
      <div className="page-head">
        <div><h1>{t("คำสั่งซื้อ")}</h1><p>{t("ค้นและกรองคำสั่งซื้อทั้งหมด เริ่มจากสถานะที่ต้องดำเนินการก่อน")}</p></div>
        {can(Perm.ORDERS_CREATE) && <div className="actions"><Link className="mh-btn mh-btn--primary mh-btn--sm btn-link" to="/orders/new">{t("สร้างออเดอร์แทนลูกค้า")}</Link></div>}
      </div>
      <div className="list-tabs" role="group" aria-label={t("กรองตามสถานะ")}>
        {STATUS_TABS.map((t) => <button key={t.key} type="button" className="tab" aria-pressed={status === t.key} onClick={() => set({ status: t.key })}>{t.label}</button>)}
      </div>
      <form className="toolbar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q: draft.trim() }); }}>
        <div className="searchbox">
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <label htmlFor="s" style={{ position: "absolute", left: -9999 }}>{t("ค้นหาคำสั่งซื้อ")}</label>
          <input className="mh-input" id="s" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("เลขที่สั่งซื้อ ชื่อ หรือเบอร์โทร")} />
        </div>
        <button className="mh-btn mh-btn--secondary mh-btn--sm" type="submit">{t("ค้นหา")}</button>
        <select className="mh-select" aria-label={t("ช่องทาง")} style={{ width: "auto" }} value={channel} onChange={(e) => set({ channel: e.target.value })}>
          <Options all={t("ทุกช่องทาง")} items={CHANNELS} />
        </select>
        <button type="button" className="mh-chip" aria-pressed={refundDue} onClick={() => set({ refund: refundDue ? "" : "due" })}>{t("รอคืนเงิน")}</button>
        <button type="button" className="mh-chip" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? t("เสียงเตือน: เปิด") : t("เสียงเตือน: ปิด")}</button>
      </form>
      <ErrorNotice error={list.error} />
      <div className="mh-tablewrap orders-table">
        <table className="mh-table">
          <thead><tr><th>{t("เลขที่สั่งซื้อ")}</th><th>{t("ลูกค้า")}</th><th>{t("โทร")}</th><th>{t("วิธีรับ")}</th><th>{t("นัดรับ")}</th><th className="r">{t("ยอดรวม")}</th><th>{t("สถานะ")}</th><th>{t("สั่งเมื่อ")}</th></tr></thead>
          <tbody>
            {list.data?.items.map((o) => (
              <tr key={o.number}>
                <td><Link className="mh-code" to={`/orders/${o.number}`}>{o.number}</Link>{o.channel !== OrderChannel.ONLINE && <><br /><span className="tag">{label("OrderChannel", o.channel)}</span></>}</td><td className="wrap">{o.customer_name}</td><td className="num">{o.phone}</td>
                <td className="wrap">{o.shipping_method.name}</td><td className="wrap">{showDate(o.requested_date)}</td>
                <td className="r">{o.total_satang === null ? t("รอแจ้งค่าส่ง") : formatTHB(o.total_satang)}</td>
                <td><StatusPill {...orderPill(o)} /></td><td className="wrap">{showDate(o.created_at)}</td>
              </tr>
            ))}
            {list.data && list.data.items.length === 0 && <tr><td colSpan={8} className="ink-muted">{t("ไม่พบคำสั่งซื้อ")}</td></tr>}
          </tbody>
        </table>
      </div>
      {/* Phones and small tablets: one card per order, so the status and the amount are never scrolled out of view. */}
      <ul className="order-cards" aria-label={t("รายการคำสั่งซื้อ")}>
        {list.data?.items.map((o) => (
          <li key={o.number}>
            <Link className="order-card" to={`/orders/${o.number}`}>
              <span className="oc-top"><span className="mh-code">{o.number}</span><StatusPill {...orderPill(o)} /></span>
              <span className="oc-name">{o.customer_name} · <span className="num">{o.phone}</span></span>
              <span className="oc-meta">{o.shipping_method.name}{o.channel !== OrderChannel.ONLINE && ` · ${label("OrderChannel", o.channel)}`}</span>
              <span className="oc-bottom"><span className="ink-muted">{t("นัดรับ")} {showDate(o.requested_date)}</span><span className="bold num">{o.total_satang === null ? t("รอแจ้งค่าส่ง") : formatTHB(o.total_satang)}</span></span>
            </Link>
          </li>
        ))}
        {list.data && list.data.items.length === 0 && <li className="ink-muted order-cards__empty">{t("ไม่พบคำสั่งซื้อ")}</li>}
      </ul>
      <div className="pager">
        <p className="sm ink-muted">{total === 0 ? t("ไม่มีรายการ") : t("แสดง {0} ถึง {1} จาก {2} รายการ", offset + 1, Math.min(offset + PAGE, total), total)}</p>
        <div className="mh-row" style={{ gap: 8 }}>
          <button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>{t("ก่อนหน้า")}</button>
          <button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>{t("ถัดไป")}</button>
        </div>
      </div>
    </>
  );
}
