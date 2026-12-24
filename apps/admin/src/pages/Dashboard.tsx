import { Perm } from "@maehai/api-client";
import { StatTile, StatusPill, formatTHB } from "@maehai/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { KEY } from "../lib/queries";
import { ErrorNotice } from "../components/Notice";
import { TodoList } from "../components/TodoList";
import { RevenueChart } from "../components/RevenueChart";
import { api, unwrap } from "../lib/api";
import { useAuth } from "../lib/auth";
import { orderPill } from "../lib/status";
import { showDate, t } from "../i18n";

const RANGES = [{ days: 1, label: t("วันนี้") }, { days: 7, label: t("7 วัน") }, { days: 30, label: t("30 วัน") }];

function delta(cur: number, prev: number, higherIsBetter = true) {
  if (prev === 0) return undefined;
  const pct = ((cur - prev) / prev) * 100;
  if (Math.abs(pct) < 0.05) return undefined;
  const up = pct > 0;
  return { text: `${Math.abs(pct).toFixed(1)}%`, direction: (up === higherIsBetter ? "up" : "down") as "up" | "down", note: t("จากช่วงก่อนหน้า") };
}

export function Dashboard() {
  const { can } = useAuth();
  const [days, setDays] = useState(7);
  const showMoney = can(Perm.REPORTS_VIEW);
  const todoOnly = useQuery({ queryKey: [KEY.todo], enabled: !showMoney, queryFn: async () => unwrap(await api.GET("/api/admin/reports/todo")) });
  const q = useQuery({ queryKey: [KEY.summary, days], enabled: showMoney, queryFn: async () => unwrap(await api.GET("/api/admin/reports/summary", { params: { query: { days } } })) });
  const recent = useQuery({ queryKey: [KEY.orders, "recent"], enabled: can(Perm.ORDERS_VIEW), queryFn: async () => unwrap(await api.GET("/api/admin/orders", { params: { query: { limit: 5 } } })) });
  const s = q.data;
  const maxQty = Math.max(1, ...(s?.top_products.map((p) => p.quantity) ?? [1]));
  const maxShip = Math.max(1, ...(s?.by_shipping.map((p) => p.revenue_satang) ?? [1]));

  return (
    <div className="dash">
      <div className="topbar">
        <h1>{t("ภาพรวม")}</h1>
        {showMoney && <div className="seg" role="group" aria-label={t("ช่วงเวลา")}>
          {RANGES.map((r) => <button key={r.days} aria-pressed={days === r.days} onClick={() => setDays(r.days)}>{r.label}</button>)}
        </div>}
      </div>
      {!showMoney && todoOnly.data && (
        <section className="apanel">
          <h2>{t("ต้องจัดการ")}</h2>
          <TodoList todo={todoOnly.data} />
        </section>
      )}
      <ErrorNotice error={q.error} />
      {q.isLoading && <p className="ink-muted">{t("กำลังโหลด…")}</p>}
      {s && (
        <>
          <p className="sm ink-muted">{t("นับยอดขายตามวันที่ยืนยันการชำระเงิน เวลาประเทศไทย ไม่รวมคำสั่งซื้อที่ยกเลิกหรือยังไม่ชำระ")}</p>
          <div className="tiles tiles--4">
            <StatTile label={t("ยอดขาย")} value={formatTHB(s.current.revenue_satang, { hideZeroSatang: true })} delta={delta(s.current.revenue_satang, s.previous.revenue_satang)} series={s.daily.map((d) => d.revenue_satang)} />
            <StatTile label={t("คำสั่งซื้อที่ชำระแล้ว")} value={String(s.current.paid_orders)} delta={delta(s.current.paid_orders, s.previous.paid_orders)} />
            <StatTile label={t("ยอดเฉลี่ยต่อคำสั่งซื้อ")} value={formatTHB(s.current.avg_order_satang, { hideZeroSatang: true })} delta={delta(s.current.avg_order_satang, s.previous.avg_order_satang)} />
            <StatTile label={t("สั่งเข้ามาใหม่")} value={String(s.orders_created)} />
          </div>

          {(s.cancelled_paid.orders > 0 || s.cancelled_paid.waiting_orders > 0) && (
            <div className={`notice ${s.cancelled_paid.waiting_orders > 0 ? "notice--warn" : "notice--info"}`} role="note">
              <p>{s.cancelled_paid.orders > 0 && <><b>{t("ยกเลิกหลังชำระเงิน:")}</b> {s.cancelled_paid.orders} {t("ออเดอร์##count")} · {formatTHB(s.cancelled_paid.amount_satang)} · {t("ไม่นับเป็นยอดขาย")}<br /></>}
                {s.cancelled_paid.waiting_orders > 0 && <><Link className="bold" to="/orders?refund=due">{t("รอคืนเงิน {0} ออเดอร์ {1}", s.cancelled_paid.waiting_orders, formatTHB(s.cancelled_paid.waiting_satang))}</Link></>}</p>
            </div>
          )}
          <div className="cols cols--2-1 cols--dash">
            <section className="apanel"><h2>{t("ยอดขายรายวัน")}</h2><RevenueChart daily={s.daily} /></section>
            <section className="apanel dash-todo">
              <h2>{t("ต้องจัดการ")}</h2>
              <TodoList todo={s.todo} />
            </section>
          </div>

          <div className="cols">
            <section className="apanel">
              <h2>{t("สินค้าขายดี (ชิ้น)")}</h2>
              {s.top_products.length === 0 ? <p className="ink-muted">{t("ยังไม่มียอดขายในช่วงนี้")}</p> : (
                <ul className="hbar">{s.top_products.map((p) => (
                  <li key={p.name}><span>{p.name}</span><span className="track"><span className="fill" style={{ display: "block", width: `${(p.quantity / maxQty) * 100}%` }} /></span><span className="num bold">{p.quantity}</span></li>
                ))}</ul>
              )}
            </section>
            <section className="apanel">
              <h2>{t("ยอดขายตามวิธีรับสินค้า")}</h2>
              {s.by_shipping.length === 0 ? <p className="ink-muted">{t("ยังไม่มียอดขายในช่วงนี้")}</p> : (
                <ul className="hbar">{s.by_shipping.map((p) => (
                  <li key={p.name}><span>{p.name}</span><span className="track"><span className="fill fill--y" style={{ display: "block", width: `${(p.revenue_satang / maxShip) * 100}%` }} /></span><span className="num bold">{formatTHB(p.revenue_satang, { hideZeroSatang: true })}</span></li>
                ))}</ul>
              )}
            </section>
          </div>
        </>
      )}

      {can(Perm.ORDERS_VIEW) && <section className="apanel">
        <div className="apanel-head"><h2>{t("คำสั่งซื้อล่าสุด")}</h2><Link className="sm bold" to="/orders">{t("ดูทั้งหมด")}</Link></div>
        <div className="mh-tablewrap" style={{ border: 0 }}>
          <table className="mh-table">
            <thead><tr><th>{t("เลขที่สั่งซื้อ")}</th><th>{t("ลูกค้า")}</th><th>{t("วิธีรับ")}</th><th className="r">{t("ยอดรวม")}</th><th>{t("สถานะ")}</th><th>{t("สั่งเมื่อ")}</th></tr></thead>
            <tbody>
              {recent.data?.items.map((o) => (
                <tr key={o.number}>
                  <td><Link className="mh-code" to={`/orders/${o.number}`}>{o.number}</Link></td><td>{o.customer_name}</td><td>{o.shipping_method.name}</td>
                  <td className="r">{o.total_satang === null ? t("รอแจ้งค่าส่ง") : formatTHB(o.total_satang)}</td><td><StatusPill {...orderPill(o)} /></td><td>{showDate(o.created_at)}</td>
                </tr>
              ))}
              {recent.data?.items.length === 0 && <tr><td colSpan={6} className="ink-muted">{t("ยังไม่มีคำสั่งซื้อ")}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>}
    </div>
  );
}
