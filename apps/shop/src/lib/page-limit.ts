/** The most pages one address may open in a minute. Each page is built from several requests to the API, which come from this
 * server and carry no visitor's address, so the API cannot tell visitors apart: it is done here (docs/specs/operations.md, part 7).
 * Counted in memory, because one shop server runs. A restart starts over, which is fine for a flood. */
const PAGES = 240;            // phones of one mobile network can share an address
const WINDOW = 60_000;
const MOST = 20_000;          // addresses remembered, so the list itself cannot be used to fill the memory

const seen = new Map<string, { n: number; until: number }>();

/** One IPv6 customer owns a whole /64: changing address inside it must not start a new count. Same rule as the API's. */
export function who(ip: string): string {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1]!;
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const all = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}

/** The visitor's address, from what our own proxies wrote. Null for requests from this machine, such as Docker's health check. */
export function visitor(forwardedFor: string | null, proxies: number): string | null {
  const parts = (forwardedFor ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const ip = parts[Math.max(0, parts.length - proxies)] ?? "";
  return !ip || ip === "::1" || /^(::ffff:)?127\./i.test(ip) ? null : who(ip);
}

/** Seconds to wait, or 0 when this page may be opened. */
export function tooMany(address: string, now = Date.now()): number {
  let entry = seen.get(address);
  if (!entry || entry.until <= now) {
    if (seen.size >= MOST) { for (const [k, v] of seen) if (v.until <= now) seen.delete(k); if (seen.size >= MOST) seen.clear(); }
    seen.set(address, entry = { n: 0, until: now + WINDOW });
  }
  return ++entry.n > PAGES ? Math.ceil((entry.until - now) / 1000) : 0;
}
