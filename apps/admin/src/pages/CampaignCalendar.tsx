import { useState } from "react";
import { Link } from "react-router-dom";
import type { Campaign } from "../lib/api";
import { lang, t, label } from "../i18n";

const MONTHS = [t("ม.ค."), t("ก.พ."), t("มี.ค."), t("เม.ย."), t("พ.ค."), t("มิ.ย."), t("ก.ค."), t("ส.ค."), t("ก.ย."), t("ต.ค."), t("พ.ย."), t("ธ.ค.")];
const TONE: Record<string, string> = { live: "var(--leaf)", scheduled: "#0b5d82", draft: "var(--surface-300)", ended: "var(--ink-muted)" };
/** Festivals worth a campaign. Months are approximate: lunar dates move every year, so staff set the exact days. */
const FESTIVALS = [
  { name: t("ตรุษจีน"), keyword: "ตรุษจีน", month: 2 },
  { name: t("สงกรานต์"), keyword: "สงกรานต์", month: 4 },
  { name: t("แห่เทียนพรรษา"), keyword: "เทียนพรรษา", month: 7 },
  { name: t("วันแม่"), keyword: "วันแม่", month: 8 },
  { name: t("เทศกาลกินเจ"), keyword: "กินเจ", month: 10 },
  { name: t("ลอยกระทง"), keyword: "ลอยกระทง", month: 11 },
  { name: t("ปีใหม่"), keyword: "ปีใหม่", month: 12 },
];
/** Thai readers see the Buddhist year. */
const shownYear = (year: number) => (lang === "th" ? year + 543 : year);
const BKK_YEAR = (iso: string) => Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Bangkok", year: "numeric" }).format(new Date(iso)));

/** The year at a glance: one row per campaign, a bar over the months it runs. Click a bar to open it. */
export function CampaignCalendar({ campaigns }: { campaigns: Campaign[] }) {
  const thisYear = BKK_YEAR(new Date().toISOString());
  const [year, setYear] = useState(thisYear);
  const yearStart = Date.UTC(year, 0, 1) - 7 * 3600_000;          // Bangkok midnight, 1 January
  const yearEnd = Date.UTC(year + 1, 0, 1) - 7 * 3600_000;
  const span = yearEnd - yearStart;
  const rows = campaigns.filter((c) => BKK_YEAR(c.starts_at) <= year && BKK_YEAR(c.ends_at) >= year);
  const yearCampaigns = campaigns.filter((c) => BKK_YEAR(c.starts_at) === year);
  const missing = FESTIVALS.filter((f) => !yearCampaigns.some((c) => c.name.includes(f.keyword)));
  const pct = (t: number) => Math.min(100, Math.max(0, ((t - yearStart) / span) * 100));

  return (
    <section className="panel" aria-label={t("ปฏิทินแคมเปญปี {0}", shownYear(year))} style={{ overflowX: "auto" }}>
      <div className="mh-row" style={{ gap: 8 }}>
        <button className="mh-btn mh-btn--secondary mh-btn--sm" type="button" aria-label={t("ปีก่อน")} onClick={() => setYear(year - 1)}>‹</button>
        <b style={{ font: "500 18px/1 var(--font-display)" }}>{t("ปี")} {shownYear(year)}</b>
        <button className="mh-btn mh-btn--secondary mh-btn--sm" type="button" aria-label={t("ปีถัดไป")} onClick={() => setYear(year + 1)}>›</button>
        {year !== thisYear && <button className="mh-btn mh-btn--secondary mh-btn--sm" type="button" onClick={() => setYear(thisYear)}>{t("ปีนี้")}</button>}
      </div>
      <div style={{ minWidth: 760, display: "grid", gridTemplateColumns: "180px repeat(12, minmax(0, 1fr))", gap: "8px 0", fontSize: 13, marginTop: 12 }}>
        <span />
        {MONTHS.map((m) => <span key={m} className="muted" style={{ fontWeight: 600, textAlign: "center" }}>{m}</span>)}
        {rows.length === 0 && <p className="ink-muted" style={{ gridColumn: "1 / -1", margin: 0 }}>{t("ยังไม่มีแคมเปญในปีนี้")}</p>}
        {rows.map((c) => {
          const s = pct(Math.max(Date.parse(c.starts_at), yearStart));
          const e = pct(Math.min(Date.parse(c.ends_at), yearEnd));
          return (
            <div key={c.id} style={{ display: "contents" }}>
              <Link to={`/campaigns/${c.id}`} style={{ gridColumn: 1, alignSelf: "center", color: "var(--ink)", fontWeight: 600, textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</Link>
              <div style={{ gridColumn: "2 / 14", position: "relative", height: 28, alignSelf: "center" }}>
                <Link to={`/campaigns/${c.id}`} aria-label={`${c.name} · ${label("CampaignStatus", c.status)}`}
                  style={{ position: "absolute", left: `${s}%`, width: `${Math.max(e - s, 0.8)}%`, top: 0, bottom: 0, borderRadius: 6, background: TONE[c.status],
                    border: c.status === "draft" ? "2px dashed var(--ink-muted)" : "none", color: c.status === "draft" ? "var(--ink)" : "#fff",
                    display: "flex", alignItems: "center", padding: "0 8px", fontSize: 12, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap", overflow: "hidden" }}>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
      {missing.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <b style={{ fontSize: 14 }}>{t("เทศกาลปี")} {shownYear(year)} {t("ที่ยังไม่มีแคมเปญ")}</b>
          <p className="small muted" style={{ margin: "4px 0 8px" }}>{t("เดือนโดยประมาณ วันที่แน่นอนของวันลอยกระทงหรือตรุษจีน ขึ้นกับปฏิทินจันทรคติ ให้ระบุเองตอนสร้างแคมเปญ")}</p>
          <div className="mh-chips">
            {missing.map((f) => (
              <Link key={f.name} className="mh-chip" to="/campaigns/new" style={{ textDecoration: "none" }}>{f.name} · {MONTHS[f.month - 1]} {t("+ สร้าง")}</Link>
            ))}
          </div>
        </div>
      )}
      <div className="small muted" style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 12 }}>
        <span>{t("● กำลังแสดง")}</span><span>{t("● ตั้งเวลาแล้ว")}</span><span>{t("● จบแล้ว")}</span><span>{t("ร่างมีเส้นประ")}</span>
      </div>
    </section>
  );
}
