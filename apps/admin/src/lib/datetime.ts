import { formatDateTime } from "@maehai/ui";
import { lang, t } from "../i18n";

/** Everything is shown and typed in Thailand's time, wherever the browser is. */
const TZ = "Asia/Bangkok";
const WALL_CLOCK = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

/** A stored moment for <input type="datetime-local">, and back. Empty = no limit. */
export const toLocalInput = (iso?: string | null) => (iso ? WALL_CLOCK.format(new Date(iso)).replace(" ", "T") : "");
export const fromLocalInput = (v: string) => (v ? new Date(`${v}:00+07:00`).toISOString() : null);
/** A moment as staff read it, or `empty` when there is none. */
export const showDateTime = (iso?: string | null, empty: string = t("ไม่กำหนด")) => (iso ? formatDateTime(iso, lang) : empty);
/** Today's date in Thailand as YYYY-MM-DD, for <input type="date">. The UTC date is still yesterday until 07:00. */
export const today = (now = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(now);
