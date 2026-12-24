import { ChartUnit, Perm, type LabelledEnum, type Schemas } from "@maehai/api-client";
import { StatTile, formatTHB } from "@maehai/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { EmptyState } from "../../components/EmptyState";
import { ErrorNotice } from "../../components/Notice";
import { RevenueChart } from "../../components/RevenueChart";
import { TodoList } from "../../components/TodoList";
import { label, showDate, t } from "../../i18n";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { change, count } from "../../lib/compare";
import { KEY } from "../../lib/queries";
import { CompareTable, type CompareRow } from "./CompareTable";
import { showWindow, useChoice } from "./period";
import { LedgerButton } from "./LedgerButton";
import { PeriodBar } from "./PeriodBar";

type Overview = Schemas["OverviewOut"];
type Figures = Schemas["Figures"];
const baht = (n: number) => formatTHB(n, { hideZeroSatang: true });
/** Averages to the baht: their satang mean nothing. */
const average = (n: number) => baht(Math.round(n / 100) * 100);

const CHART_TITLE = { [ChartUnit.HOUR]: t("ยอดขายรายชั่วโมง"), [ChartUnit.DAY]: t("ยอดขายรายวัน"), [ChartUnit.WEEK]: t("ยอดขายรายสัปดาห์") };

/** Which days these figures are about. Read from the answer, so it never names other days than the figures do. */
function Explain({ d }: { d: Overview }) {
  const w = d.period, before = d.compared_with;
  return (
    <div className="dash-explain">
      <p>
        <b>{showWindow(w)}</b>
        {before && <> {t("เทียบกับ")} <b>{showWindow(before)}</b></>}
        {before && before.days !== w.days && <> · {t("{0} วัน เทียบกับ {1} วัน", w.days, before.days)}</>}
      </p>
      {before && !d.compare_has_data && <p>{t("ยังไม่มีข้อมูลในช่วงที่เทียบ")}{d.first_sale_at && <> {t("เริ่มมียอดขายในระบบวันที่ {0}", showDate(d.first_sale_at))}</>}</p>}
      {d.compare_has_data && before && d.first_sale_at && Date.parse(d.first_sale_at) > Date.parse(`${before.first}T00:00:00+07:00`) + 86_400_000 && <p>{t("ช่วงที่เทียบมีข้อมูลไม่ครบ เริ่มมียอดขายในระบบวันที่ {0}", showDate(d.first_sale_at))}</p>}
      {d.overlaps && <p>{t("สองช่วงนี้มีวันที่ซ้ำกัน")}</p>}
      <p className="ink-muted">{t("ยอดขายจากคำสั่งซื้อในระบบ รวมค่าจัดส่ง ไม่รวมเงินขายหน้าร้านและคำสั่งซื้อที่ยกเลิก")}</p>
    </div>
  );
}

function Tiles({ d }: { d: Overview }) {
  const c = d.current, p = d.previous;
  const tile = (key: keyof Figures, format: (n: number) => string, better?: "up" | "down") => ({
    value: format(c[key]),
    ...(p && { change: change(c[key], p[key], { orders: p.paid_orders, format, better }), before: p[key] === 0 && c[key] !== 0 ? t("ช่วงเทียบไม่มียอด") : t("จาก {0}", format(p[key])) }),
  });
  const perDay = p && d.compared_with && d.compared_with.days !== d.period.days
    ? ` · ${t("เฉลี่ยวันละ {0} เทียบกับ {1}", average(c.revenue_satang / d.period.days), average(p.revenue_satang / d.compared_with.days))}` : "";
  return (
    <div className="tiles tiles--6">
      <StatTile label={t("ยอดขาย")} {...tile("revenue_satang", baht, "up")} note={t("สินค้า {0} · ค่าจัดส่ง {1}", baht(c.goods_satang), baht(c.shipping_satang)) + perDay} />
      <StatTile label={t("คำสั่งซื้อที่ชำระแล้ว")} {...tile("paid_orders", count, "up")} />
      <StatTile label={t("ยอดเฉลี่ยต่อคำสั่งซื้อ")} {...tile("avg_order_satang", average, "up")} />
      <StatTile label={t("ลูกค้าใหม่")} {...tile("new_customers", count, "up")} note={t("สั่งซื้อและชำระเงินครั้งแรก")} />
      <StatTile label={t("ลูกค้าที่กลับมาซื้อ")} {...tile("returning_customers", count, "up")} />
      <StatTile label={t("ส่วนลดที่ให้")} {...tile("discount_satang", baht)}
        note={t("โปรโมชัน {0} · โค้ด {1}", baht(c.promotion_discount_satang), baht(c.coupon_discount_satang)) + (c.free_shipping_orders ? ` · ${t("ส่งฟรี {0} ออเดอร์", c.free_shipping_orders)}` : "")} />
    </div>
  );
}

type Money = { revenue_satang: number; orders: number };
const moneyRow = (now: Money, before: Money | null) => ({
  now: baht(now.revenue_satang),
  ...(before && { before: baht(before.revenue_satang), change: change(now.revenue_satang, before.revenue_satang, { orders: before.orders, format: baht, better: "up" as const }) }),
});

function Split({ d, title, rows, names }: { d: Overview; title: string; rows: Schemas["SplitOut"][]; names?: LabelledEnum }) {
  const total = d.current.revenue_satang;
  return (
    <section className="apanel">
      <h2>{title}</h2>
      <CompareTable of={title} compared={!!d.previous} rows={rows.map((r): CompareRow => ({
        key: r.key, name: names ? label(names, r.key) : r.name ?? "–", ...moneyRow(r.current, r.previous),
        note: [t("{0} ออเดอร์", count(r.current.orders)), total > 0 && `${Math.round((r.current.revenue_satang / total) * 100)}%`, r.current.fee_satang > 0 && t("ค่าธรรมเนียม {0}", baht(r.current.fee_satang))].filter(Boolean).join(" · "),
      }))} />
    </section>
  );
}

function Branches({ d, onPick }: { d: Overview; onPick: (code: string) => void }) {
  return (
    <section className="apanel">
      <h2>{t("แยกตามสาขา")}</h2>
      <CompareTable of={t("สาขา")} compared={!!d.previous} rows={d.by_branch.map((b): CompareRow => ({
        key: b.code ?? "", ...moneyRow(b.current, b.previous),
        name: b.code ? <button type="button" className="linkish" onClick={() => onPick(b.code!)}>{b.name}{b.is_central && ` ${t("(คลังกลาง)")}`}</button> : t("ไม่ระบุสาขา"),
        note: [t("{0} ออเดอร์", count(b.current.orders)), t("เฉลี่ย {0}", average(b.current.orders ? b.current.revenue_satang / b.current.orders : 0)),
          b.is_central && b.current.revenue_satang > 0 && t("รับที่ร้าน {0} · จัดส่ง {1}", baht(b.current.pickup_satang), baht(b.current.revenue_satang - b.current.pickup_satang))].filter(Boolean).join(" · "),
      }))} />
    </section>
  );
}

function Products({ d }: { d: Overview }) {
  const rows = (list: Schemas["ProductSales"][]) => list.map((p): CompareRow => ({
    key: String(p.id), name: p.name, note: baht(p.current.goods_satang), now: count(p.current.quantity),
    ...(p.previous && { before: count(p.previous.quantity), change: change(p.current.quantity, p.previous.quantity, { better: "up" }) }),
  }));
  const moved = [...rows(d.products.up), ...rows(d.products.down)];
  return (
    <div className="cols">
      <section className="apanel"><h2>{t("สินค้าขายดี (ชิ้น)")}</h2>
        <CompareTable of={t("สินค้า")} compared={!!d.previous} rows={rows(d.products.best)} />
        {d.current.coupon_discount_satang > 0 && <p className="sm ink-muted">{t("ยอดเงินของสินค้ายังไม่หักโค้ดส่วนลด")}</p>}
      </section>
      {d.previous && <section className="apanel"><h2>{t("สินค้าที่เปลี่ยนแปลงมากที่สุด (ชิ้น)")}</h2>
        {moved.length ? <CompareTable of={t("สินค้า")} compared rows={moved} /> : <p className="ink-muted">{t("ยอดขายสินค้าไม่เปลี่ยนแปลง")}</p>}
      </section>}
    </div>
  );
}

function Operations({ d }: { d: Overview }) {
  const c = d.current, p = d.previous;
  const row = (key: keyof Figures, name: string, format: (n: number) => string, better?: "up" | "down", note?: string): CompareRow => ({
    key, name, note, now: format(c[key]), ...(p && { before: format(p[key]), change: change(c[key], p[key], { format, better }) }),
  });
  return (
    <section className="apanel">
      <h2>{t("งานในช่วงนี้")}</h2>
      <CompareTable of={t("รายการ")} compared={!!p} rows={[
        row("orders_created", t("สั่งเข้ามาใหม่"), count, "up"),
        row("cancelled_unpaid_orders", t("ยกเลิกก่อนชำระเงิน"), count, "down"),
        row("cancelled_paid_orders", t("ยกเลิกหลังชำระเงิน"), count, "down", c.cancelled_paid_satang > 0 ? t("{0} ไม่นับเป็นยอดขาย", baht(c.cancelled_paid_satang)) : undefined),
        row("waste_satang", t("ของเสีย (ราคาขาย)"), baht, "down", c.waste_units_without_value > 0 ? t("อีก {0} ชิ้นไม่มีราคาบันทึกไว้", count(c.waste_units_without_value)) : undefined),
        row("counter_units", t("ขายหน้าร้าน (ชิ้น)"), count, undefined, t("ตามที่พนักงานบันทึก")),
      ]} />
    </section>
  );
}

/** Sales of the branches this person may see, next to those of other days. */
export function Sales() {
  const { can } = useAuth();
  const state = useChoice();
  const { choice, update } = state;
  const q = useQuery({
    queryKey: [KEY.overview, choice], placeholderData: keepPreviousData,
    queryFn: async () => unwrap(await api.GET("/api/admin/reports/overview", { params: { query: choice } })),
  });
  const todo = useQuery({ queryKey: [KEY.todo], queryFn: async () => unwrap(await api.GET("/api/admin/reports/todo")) });
  const d = q.data;
  const only = d && !d.all_branches && d.branches.length === 1 ? d.branches[0] : undefined;
  const due = d?.refunds_due;

  const todoPanel = todo.data && (
    <section className="apanel dash-todo">
      <div><h2>{t("ต้องจัดการ")}</h2><p className="sm ink-muted">{t("ตอนนี้ ไม่ขึ้นกับช่วงเวลาที่เลือก")}</p></div>
      {due && due.orders > 0 && <p className="notice notice--warn"><Link className="bold" to="/orders?refund=due">{t("รอคืนเงิน {0} ออเดอร์ {1}", due.orders, baht(due.amount_satang))}</Link></p>}
      <TodoList todo={todo.data} />
    </section>
  );
  if (d && d.branches.length === 0) return <><EmptyState title={t("ยังไม่ได้กำหนดสาขา")} hint={t("ให้เจ้าของร้านกำหนดสาขาของคุณที่หน้า “พนักงานและสิทธิ์” แล้วยอดขายของสาขาจะแสดงที่นี่")} />{todoPanel}</>;
  return (
    <>
      {only && <p className="bold">{only.name}</p>}
      <PeriodBar state={state} data={d} />
      <ErrorNotice error={q.error} />
      {q.isLoading && <p className="ink-muted">{t("กำลังโหลด…")}</p>}
      {!d && todoPanel}
      {d && (
        <div className={`dash-body${q.isPlaceholderData ? " dash-body--old" : ""}`} aria-busy={q.isPlaceholderData}>
          <Explain d={d} />
          {can(Perm.REPORTS_VIEW) && !choice.branch && <LedgerButton first={d.period.first} last={d.period.last} />}
          <Tiles d={d} />
          <div className="cols cols--2-1 cols--dash">
            <section className="apanel"><h2>{CHART_TITLE[d.chart.unit]}</h2><RevenueChart chart={d.chart} /></section>
            {todoPanel}
          </div>
          {d.branches.length > 1 && !choice.branch && <Branches d={d} onPick={(branch) => { update({ branch }); window.scrollTo({ top: 0 }); }} />}
          <Products d={d} />
          <div className="cols">
            <Split d={d} title={t("ช่องทางการขาย")} rows={d.by_channel} names="OrderChannel" />
            <Split d={d} title={t("วิธีรับสินค้า")} rows={d.by_shipping} />
            <Split d={d} title={t("วิธีชำระเงิน")} rows={d.by_payment} names="PaymentMethod" />
            <Operations d={d} />
          </div>
        </div>
      )}
    </>
  );
}
