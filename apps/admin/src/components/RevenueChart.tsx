import { ChartUnit, type Schemas } from "@maehai/api-client";
import { formatTHB } from "@maehai/ui";
import { useEffect, useRef, useState } from "react";
import { showDate, t } from "../i18n";
import { showDays } from "../pages/dashboard/period";

type Point = Schemas["PointOut"];
const H = 240, L = 52, R = 14, T = 14, B = 30;

/** Rounds up to a "nice" axis maximum in baht (1, 2, 5 x 10^n). */
function niceMax(satang: number) {
  const baht = Math.max(satang / 100, 100);
  const p = 10 ** Math.floor(Math.log10(baht));
  const m = [1, 2, 5, 10].find((k) => k * p >= baht)!;
  return m * p * 100;
}

const money = (n: number) => formatTHB(n, { hideZeroSatang: true });
const short = (s: number) => (s >= 100000 ? `${s / 100000}k` : String(s / 100));
const name = (p: Point) => (p.hour !== null ? `${showDate(p.first)} ${String(p.hour).padStart(2, "0")}:00` : showDays(p.first, p.last));
const tick = (p: Point) => (p.hour !== null ? `${p.hour}:00` : `${Number(p.first.slice(8))}/${Number(p.first.slice(5, 7))}`);

/** Sales now as a solid line and before as a dashed one, laid over each other from their first day. */
export function RevenueChart({ chart }: { chart: Schemas["ChartOut"] }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.max(280, Math.round(e.contentRect.width))); });
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const now = chart.current, before = chart.previous ?? [];
  const n = Math.max(now.length, before.length);
  const longest = now.length >= before.length ? now : before;
  const max = niceMax(Math.max(0, ...now.map((p) => p.revenue_satang), ...before.map((p) => p.revenue_satang)));
  const x = (i: number) => (n === 1 ? L + (W - L - R) / 2 : L + (i * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const line = (ps: Point[]) => ps.map((p, i) => `${x(i)},${y(p.revenue_satang)}`).join(" ");
  const every = Math.ceil(n / Math.max(3, Math.floor((W - L - R) / 62)));
  const point = (e: { clientX: number }) => {
    const left = box.current!.getBoundingClientRect().left;
    setAt(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - left - L) / (W - L - R)) * (n - 1)))));
  };
  const i = at !== null && at < n ? at : null;
  const total = (ps: Point[]) => ps.reduce((a, p) => a + p.revenue_satang, 0);
  const read = (p: Point | undefined, all: Point[], label: string) => (i === null ? `${label} ${money(total(all))}` : p ? `${name(p)}: ${money(p.revenue_satang)}` : `${label} –`);

  return (
    <div className="rev" ref={box}>
      <p className="rev__read">
        <span><i className="rev__key" />{read(i === null ? undefined : now[i], now, t("ช่วงนี้"))}</span>
        {chart.previous && <span><i className="rev__key rev__key--before" />{read(i === null ? undefined : before[i], before, t("ช่วงเทียบ"))}</span>}
      </p>
      <svg className="chart rev__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("กราฟยอดขาย ช่วงนี้รวม {0} ดูตัวเลขทั้งหมดในตารางด้านล่าง", money(total(now)))}
        onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); }}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}><line className="grid" x1={L} x2={W - R} y1={y(f * max)} y2={y(f * max)} /><text x={L - 8} y={y(f * max) + 4} textAnchor="end">{short(f * max)}</text></g>
        ))}
        {i !== null && <line className="rev__at" x1={x(i)} x2={x(i)} y1={T} y2={H - B} />}
        {before.length > 1 && <polyline className="ln ln--before" points={line(before)} />}
        {now.length > 1 && <polyline className="ln" points={line(now)} />}
        {before.map((p, k) => (k === i || before.length === 1) && <circle key={k} className="pt pt--before" cx={x(k)} cy={y(p.revenue_satang)} r="4" />)}
        {now.map((p, k) => (k === i || now.length === 1) && <circle key={k} className="pt" cx={x(k)} cy={y(p.revenue_satang)} r="5" />)}
        {longest.map((p, k) => k % every === 0 && <text key={k} x={x(k)} y={H - 8} textAnchor={n > 1 && k === 0 ? "start" : n > 1 && k === n - 1 ? "end" : "middle"}>{tick(p)}</text>)}
      </svg>
      <details className="rev__table">
        <summary>{t("ดูเป็นตาราง")}</summary>
        <table className="cmp">
          <thead><tr><th scope="col">{chart.unit === ChartUnit.HOUR ? t("เวลา") : chart.unit === ChartUnit.WEEK ? t("สัปดาห์") : t("วันที่")}</th><th scope="col" className="r">{t("ช่วงนี้")}</th>{chart.previous && <th scope="col" className="r">{t("ช่วงเทียบ")}</th>}</tr></thead>
          <tbody>{longest.map((_, k) => (
            <tr key={k}>
              <th scope="row">{now[k] ? name(now[k]) : "–"}{before[k] && <span className="cmp__note">{t("เทียบ {0}", name(before[k]))}</span>}</th>
              <td className="r">{now[k] ? money(now[k].revenue_satang) : "–"}</td>
              {chart.previous && <td className="r">{before[k] ? money(before[k].revenue_satang) : "–"}</td>}
            </tr>
          ))}</tbody>
        </table>
      </details>
    </div>
  );
}
