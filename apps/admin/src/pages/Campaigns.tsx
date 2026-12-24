import { Perm } from "@maehai/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { formatTHB } from "@maehai/ui";
import { KEY, useRefresh } from "../lib/queries";
import { EmptyState } from "../components/EmptyState";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap } from "../lib/api";
import { useAuth } from "../lib/auth";
import { CampaignReport } from "./CampaignReport";
import { CampaignCalendar } from "./CampaignCalendar";
import { showDate, t, label } from "../i18n";

const THEMES: Record<string, string> = {
  default: t("ปกติ"), candle_festival: t("แห่เทียนพรรษา"), songkran: t("สงกรานต์"), new_year: t("ปีใหม่"),
};
const FILTERS = [
  { v: "", l: t("ทั้งหมด") }, { v: "live", l: t("กำลังแสดง") }, { v: "scheduled", l: t("ตั้งเวลาแล้ว") },
  { v: "draft", l: t("ร่าง") }, { v: "ended", l: t("จบแล้ว") },
];
const TONE: Record<string, string> = { live: "mh-status--done", scheduled: "mh-status--paid", draft: "mh-status--wait", ended: "mh-status--cancel" };
const GLYPH: Record<string, string> = { live: "●", scheduled: "◷", draft: "○", ended: "✓" };

/** Dates are shown and entered in Bangkok time, whatever the browser's zone. */
export function bangkokRange(c: { starts_at: string; ends_at: string }) {
  return t("{0} ถึง {1}", showDate(c.starts_at), showDate(c.ends_at));
}

export function Campaigns() {
  const [params, setParams] = useSearchParams();
  const { can } = useAuth();
  const canReport = can(Perm.REPORTS_VIEW);
  const requested = params.get("tab");
  const tab = requested === "report" || requested === "calendar" ? requested : "list";
  const view = tab === "report" && !canReport ? "list" : tab;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("แคมเปญ")}</h1>
          <p>{t("เปลี่ยนหน้าตาหน้าร้านตามเทศกาล ตั้งเวลาไว้ล่วงหน้า ระบบเปิดและปิดให้เองตามเวลา")}</p>
        </div>
        {view === "list" && <div className="actions"><Link className="mh-btn mh-btn--primary mh-btn--sm btn-link" to="/campaigns/new">{t("สร้างแคมเปญ")}</Link></div>}
      </div>
      <div className="list-tabs" role="tablist" aria-label={t("ส่วนของแคมเปญ")}>
        <button type="button" role="tab" className="tab" aria-selected={view === "list"} aria-pressed={view === "list"} onClick={() => setParams({})}>{t("แคมเปญ")}</button>
        <button type="button" role="tab" className="tab" aria-selected={view === "calendar"} aria-pressed={view === "calendar"} onClick={() => setParams({ tab: "calendar" })}>{t("ปฏิทิน")}</button>
        {canReport && <button type="button" role="tab" className="tab" aria-selected={view === "report"} aria-pressed={view === "report"} onClick={() => setParams({ tab: "report" })}>{t("รายงาน")}</button>}
      </div>
      {view === "report" && <><CampaignSummary /><CampaignReport /></>}
      {view === "calendar" && <CalendarTab />}
      {view === "list" && <CampaignList />}
    </>
  );
}

function CalendarTab() {
  const list = useQuery({ queryKey: [KEY.campaigns], queryFn: async () => unwrap(await api.GET("/api/admin/campaigns")) });
  return <><ErrorNotice error={list.error} />{list.data && <CampaignCalendar campaigns={list.data.items} />}</>;
}

/** Orders, goods sold and hero presses per campaign, for the whole life of each campaign. */
function CampaignSummary() {
  const q = useQuery({ queryKey: [KEY.campaignSummary], queryFn: async () => unwrap(await api.GET("/api/admin/campaign-summary")) });
  return (
    <section className="apanel" style={{ marginBottom: 16 }}>
      <h2>{t("ผลของแคมเปญ")}</h2>
      <ErrorNotice error={q.error} />
      {q.data && q.data.items.length === 0 && <p className="ink-muted">{t("ยังไม่มีแคมเปญ")}</p>}
      {q.data && q.data.items.length > 0 && (
        <div className="mh-tablewrap" style={{ border: 0 }}>
          <table className="mh-table">
            <thead><tr><th>{t("แคมเปญ")}</th><th>{t("สถานะ")}</th><th className="r">{t("ออเดอร์ที่จ่ายแล้ว")}</th><th className="r">{t("ยอดสินค้า")}</th><th className="r">{t("กดปุ่มบนหน้าแรก")}</th></tr></thead>
            <tbody>
              {q.data.items.map((c) => (
                <tr key={c.id}>
                  <td><span className="bold">{c.name}</span><br /><span className="xs ink-muted">{bangkokRange(c)}</span></td>
                  <td>{label("CampaignStatus", c.status)}</td>
                  <td className="r">{c.orders}</td>
                  <td className="r">{formatTHB(c.goods_satang, { hideZeroSatang: true })}</td>
                  <td className="r">{c.hero_clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted" style={{ margin: "8px 0 0" }}>{t("นับเฉพาะออเดอร์ที่ชำระเงินแล้วและไม่ถูกยกเลิก ในช่วงเวลาที่แคมเปญแสดงอยู่")}</p>
    </section>
  );
}

function CampaignList() {
  const reload = useRefresh();
  const nav = useNavigate();
  const { can } = useAuth();
  const canPublish = can(Perm.CAMPAIGNS_PUBLISH);
  const canEdit = can(Perm.CAMPAIGNS_EDIT);
  const copy = useMutation({
    mutationFn: async (id: number) => unwrap(await api.POST("/api/admin/campaigns/{campaign_id}/duplicate", { params: { path: { campaign_id: id } } })),
    onSuccess: (c) => { reload(KEY.campaigns); nav(`/campaigns/${c.id}`); },
  });
  const [filter, setFilter] = useState("");
  const list = useQuery({ queryKey: [KEY.campaigns], queryFn: async () => unwrap(await api.GET("/api/admin/campaigns")) });
  const end = useMutation({
    mutationFn: async (id: number) => unwrap(await api.POST("/api/admin/campaigns/{campaign_id}/end", { params: { path: { campaign_id: id } } })),
    onSuccess: () => reload(KEY.campaigns),
  });
  const items = (list.data?.items ?? []).filter((c) => !filter || c.status === filter);

  return (
    <>
      <div className="toolbar" role="group" aria-label={t("กรองตามสถานะ")}>
        {FILTERS.map((f) => <button key={f.v} type="button" className="mh-chip" aria-pressed={filter === f.v} onClick={() => setFilter(f.v)}>{f.l}</button>)}
        <span className="small muted" style={{ marginLeft: "auto" }}>{items.length} {t("รายการ##count")}</span>
      </div>
      <ErrorNotice error={list.error ?? end.error ?? copy.error} />
      <div className="mh-tablewrap">
        <table className="mh-table">
          <thead><tr><th>{t("แคมเปญ")}</th><th>{t("หน้าตา")}</th><th>{t("ช่วงเวลา")}</th><th>{t("ส่วนหัว")}</th><th>{t("สถานะ")}</th><th><span style={{ position: "absolute", left: -9999 }}>{t("จัดการ")}</span></th></tr></thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id}>
                <td className="cellname"><b>{c.name}</b><span>{c.products.length ? t("{0} สินค้าของเทศกาล", c.products.length) : t("ยังไม่ได้เลือกสินค้า")}</span></td>
                <td>{THEMES[c.theme] ?? c.theme}</td>
                <td className="wrap">{bangkokRange(c)}</td>
                <td>{c.hero_kind === "animation" ? t("ภาพเคลื่อนไหว") : c.hero_kind === "image" ? t("รูปภาพ") : t("ปกติ")}</td>
                <td><span className={`mh-status ${TONE[c.status]}`} data-glyph={GLYPH[c.status]}>{label("CampaignStatus", c.status)}</span></td>
                <td>
                  <div className="mh-row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <Link className="mh-btn mh-btn--secondary mh-btn--sm btn-link" to={`/campaigns/${c.id}`} aria-label={t("{0}แคมเปญ {1}", c.status === "ended" ? t("ดู") : t("แก้ไข"), c.name)}>{c.status === "ended" ? t("ดู") : t("แก้ไข")}</Link>
                    {canEdit && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" disabled={copy.isPending} aria-label={t("ทำซ้ำแคมเปญ {0}", c.name)} onClick={() => copy.mutate(c.id)}>{t("ทำซ้ำ")}</button>}
                    {canPublish && c.status === "live" && (
                      <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" style={{ color: "var(--danger)" }} disabled={end.isPending}
                        onClick={() => { if (window.confirm(t("จบ “{0}” ตอนนี้เลยหรือไม่ ลูกค้าจะเห็นหน้าปกติทันที", c.name))) end.mutate(c.id); }}>{t("จบก่อนกำหนด")}</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {list.data && items.length === 0 && <tr><td colSpan={6}>{(list.data?.items.length ?? 0) === 0 ? <EmptyState title={t("ยังไม่มีแคมเปญ")} hint={t("เปลี่ยนหน้าร้านตามเทศกาล ตั้งเวลาเปิดและปิดล่วงหน้า แล้วระบบจะเปลี่ยนให้เอง")}>{canEdit && <Link className="mh-btn mh-btn--primary mh-btn--sm btn-link" to="/campaigns/new">{t("สร้างแคมเปญแรก")}</Link>}</EmptyState> : <p className="ink-muted">{t("ยังไม่มีแคมเปญในกลุ่มนี้")}</p>}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
