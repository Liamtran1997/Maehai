/** Display only. Amounts are integer satang from the API; the backend owns all calculations. */
export function formatTHB(satang: number, opts: { hideZeroSatang?: boolean } = {}) {
  const baht = satang / 100;
  const whole = opts.hideZeroSatang && satang % 100 === 0;
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(baht);
}

const BE_OFFSET = 543;

/** "12 ต.ค. 2569" (Buddhist era). */
export function formatThaiDate(d: Date | string, era: "BE" | "CE" = "BE") {
  const date = typeof d === "string" ? new Date(d) : d;
  const parts = new Intl.DateTimeFormat("th-TH-u-ca-gregory", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const year = era === "BE" ? Number(get("year")) + BE_OFFSET : Number(get("year"));
  return `${get("day")} ${get("month")} ${year}`;
}

/** The date as the customer reads it: "12 ต.ค. 2569" in Thai, "12 Oct 2026" in English. */
export function formatDate(d: Date | string, lang: "th" | "en") {
  if (lang === "th") return formatThaiDate(d);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }).format(new Date(d));
}

/** The time when it is today, the day as well when it is not: "14:05 น." or "25 ธ.ค. 2569 14:05". */
export function formatClock(d: Date | string, lang: "th" | "en") {
  const day = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  if (day(new Date(d)) !== day(new Date())) return formatDateTime(d, lang);
  const time = new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
  return lang === "th" ? `${time} น.` : time;
}

/** Day and time in Thailand: "12 ต.ค. 2569 14:05" or "12 Oct 2026, 14:05". */
export function formatDateTime(d: Date | string, lang: "th" | "en") {
  return new Date(d).toLocaleString(lang === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
}

/** Days as people say them: "31 Dec 2026 – 2 Jan 2027, 13 Apr 2027". `days` are YYYY-MM-DD in order. */
export function formatDayRanges(days: string[], lang: "th" | "en") {
  const ranges: [string, string][] = [];
  for (const d of days) {
    const last = ranges[ranges.length - 1];
    if (last && Date.parse(d) - Date.parse(last[1]) === 86_400_000) last[1] = d;
    else ranges.push([d, d]);
  }
  return ranges.map(([a, b]) => (a === b ? formatDate(a, lang) : `${formatDate(a, lang)} – ${formatDate(b, lang)}`)).join(", ");
}
