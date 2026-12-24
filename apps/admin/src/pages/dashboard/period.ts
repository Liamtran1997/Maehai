import { ReportCompare, ReportPeriod, type Schemas } from "@maehai/api-client";
import { useSearchParams } from "react-router-dom";
import { showDate, t } from "../../i18n";

type Win = Schemas["WindowOut"];
export type Choice = {
  period: ReportPeriod; date_from?: string; date_to?: string;
  compare: ReportCompare; compare_from?: string; compare_to?: string;
  branch?: string;
};

const one = <T extends string>(values: Record<string, T>, v: string | null, otherwise: T) => Object.values(values).find((x) => x === v) ?? otherwise;
const isMonth = (p: ReportPeriod) => p === ReportPeriod.THIS_MONTH || p === ReportPeriod.LAST_MONTH;

/** What the page shows, kept in its address: reload, go back or send the link and it is the same. */
export function useChoice() {
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) || undefined;
  const period = one(ReportPeriod, params.get("period"), ReportPeriod.LAST_7_DAYS);
  const compare = one(ReportCompare, params.get("compare"), ReportCompare.PREVIOUS_PERIOD);
  const choice: Choice = {
    period, compare, branch: get("branch"),
    ...(period === ReportPeriod.CUSTOM && { date_from: get("date_from"), date_to: get("date_to") }),
    ...(compare === ReportCompare.CUSTOM && { compare_from: get("compare_from"), compare_to: get("compare_to") }),
  };
  const update = (over: Partial<Choice>) => {
    const next = { ...choice, ...over };
    setParams(Object.fromEntries(Object.entries(next).filter((e): e is [string, string] => !!e[1])));
  };
  /** Months go with months, other periods with the days just before, unless somebody chose otherwise. */
  const setPeriod = (p: ReportPeriod, dates: Partial<Choice> = {}) => {
    const automatic = compare === ReportCompare.PREVIOUS_PERIOD || compare === ReportCompare.PREVIOUS_MONTH;
    update({ period: p, ...dates, ...(automatic && p !== ReportPeriod.CUSTOM && { compare: isMonth(p) ? ReportCompare.PREVIOUS_MONTH : ReportCompare.PREVIOUS_PERIOD }) });
  };
  return { choice, update, setPeriod };
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
export const showDays = (first: string, last: string) => (first === last ? showDate(first) : `${showDate(first)} – ${showDate(last)}`);
/** "1 – 24 Dec 2026 (until 14:00)" */
export const showWindow = (w: Win) => showDays(w.first, w.last) + (w.until ? ` ${t("(ถึง {0})", clock(w.until))}` : "");
