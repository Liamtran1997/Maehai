import type { Change } from "@maehai/ui";
import { t } from "../i18n";

/** Below this many orders a percentage says more than the figures do: 2 to 5 orders is not "+150%". */
const ENOUGH_ORDERS = 10;

type Options = {
  /** Paid orders behind the earlier figure. Left out: always shown as an amount. */
  orders?: number;
  format?: (n: number) => string;
  better?: "up" | "down";
};

export const count = (n: number) => n.toLocaleString("en-US");

/** How a figure moved: "15.2%", or "3" when there is too little to call it a percentage. */
export function change(now: number, before: number, { orders, format = count, better }: Options = {}): Change {
  const by = now - before;
  if (by === 0) return { text: t("เท่าเดิม"), direction: "same", tone: "neutral" };
  const direction = by > 0 ? "up" : "down";
  const tone = !better ? "neutral" : direction === better ? "good" : "bad";
  const percent = orders !== undefined && orders >= ENOUGH_ORDERS && before > 0;
  return { text: percent ? `${Math.abs((by / before) * 100).toFixed(1)}%` : format(Math.abs(by)), direction, tone };
}
