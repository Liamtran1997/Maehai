import { locale, t } from "../i18n";
/** <input type="datetime-local"> works in the browser's local time (Thailand for the shop's staff). */
export const toLocalInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
/** A start or end time as staff read it. Empty = no limit. */
export const showDateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }) : t("ไม่กำหนด"));
/** Today's date in Thailand as YYYY-MM-DD, for <input type="date">. The UTC date is still yesterday until 07:00. */
export const today = (now = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(now);
