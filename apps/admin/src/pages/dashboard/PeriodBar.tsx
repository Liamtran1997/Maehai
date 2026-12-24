import { ReportCompare, ReportPeriod, type Schemas } from "@maehai/api-client";
import { useEffect, useState } from "react";
import { Options } from "../../components/Options";
import { t } from "../../i18n";
import { today } from "../../lib/datetime";
import { REPORT_COMPARES, REPORT_PERIODS } from "../../lib/options";
import type { useChoice } from "./period";

const MAX_DAYS = 366;

/** Two dates. They count as soon as they make sense together; until then the page keeps its figures. */
function Dates({ id, first, last, onChange }: { id: string; first: string; last: string; onChange: (first: string, last: string) => void }) {
  const [draft, setDraft] = useState({ first, last });
  useEffect(() => setDraft({ first, last }), [first, last]);       // the back button
  const wrong = ({ first: a, last: b }: typeof draft) =>
    !a || !b ? t("เลือกวันเริ่มและวันสิ้นสุด") : b < a ? t("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม") : b > today() ? t("เลือกได้ถึงวันนี้")
      : (Date.parse(b) - Date.parse(a)) / 86_400_000 >= MAX_DAYS ? t("เลือกได้ไม่เกิน {0} วัน", MAX_DAYS) : "";
  const set = (over: Partial<typeof draft>) => {
    const next = { ...draft, ...over };
    setDraft(next);
    if (!wrong(next)) onChange(next.first, next.last);
  };
  const problem = wrong(draft);
  return (
    <div className={`mh-field period-dates${problem ? " mh-field--error" : ""}`}>
      <div className="period-dates__in">
        <input className="mh-input" type="date" aria-label={t("ตั้งแต่วันที่")} max={today()} value={draft.first} aria-describedby={problem ? `${id}-e` : undefined} onChange={(e) => set({ first: e.target.value })} />
        <span aria-hidden="true">–</span>
        <input className="mh-input" type="date" aria-label={t("ถึงวันที่")} max={today()} value={draft.last} aria-describedby={problem ? `${id}-e` : undefined} onChange={(e) => set({ last: e.target.value })} />
      </div>
      {problem && <p className="mh-help" id={`${id}-e`} role="alert">{problem}</p>}
    </div>
  );
}

export function PeriodBar({ state, data }: { state: ReturnType<typeof useChoice>; data?: Schemas["OverviewOut"] }) {
  const { choice, update, setPeriod } = state;
  // Choosing days yourself starts from the days on the screen.
  const shown = data?.period, before = data?.compared_with ?? shown;
  const pickPeriod = (p: ReportPeriod) => setPeriod(p, p === ReportPeriod.CUSTOM ? { date_from: shown?.first ?? today(), date_to: shown?.last ?? today() } : {});
  const pickCompare = (c: ReportCompare) => update({ compare: c, ...(c === ReportCompare.CUSTOM && { compare_from: before?.first ?? today(), compare_to: before?.last ?? today() }) });
  return (
    <div className="period-bar">
      <div className="mh-field"><label className="mh-label" htmlFor="rp">{t("ช่วงเวลา")}</label>
        <select className="mh-select" id="rp" value={choice.period} onChange={(e) => pickPeriod(e.target.value as ReportPeriod)}><Options items={REPORT_PERIODS} /></select>
        {choice.period === ReportPeriod.CUSTOM && <Dates id="rp" first={choice.date_from ?? ""} last={choice.date_to ?? ""} onChange={(date_from, date_to) => update({ date_from, date_to })} />}
      </div>
      <div className="mh-field"><label className="mh-label" htmlFor="rc">{t("เทียบกับ")}</label>
        <select className="mh-select" id="rc" value={choice.compare} onChange={(e) => pickCompare(e.target.value as ReportCompare)}><Options items={REPORT_COMPARES} /></select>
        {choice.compare === ReportCompare.CUSTOM && <Dates id="rc" first={choice.compare_from ?? ""} last={choice.compare_to ?? ""} onChange={(compare_from, compare_to) => update({ compare_from, compare_to })} />}
      </div>
      {data && data.branches.length > 1 && (
        <div className="mh-field"><label className="mh-label" htmlFor="rb">{t("สาขา")}</label>
          <select className="mh-select" id="rb" value={choice.branch ?? ""} onChange={(e) => update({ branch: e.target.value || undefined })}>
            <Options items={data.branches.map((b) => ({ v: b.code, l: b.name }))} all={t("ทุกสาขา")} />
          </select>
        </div>
      )}
    </div>
  );
}
