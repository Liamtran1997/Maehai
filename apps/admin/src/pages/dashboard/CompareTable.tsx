import { Delta, type Change } from "@maehai/ui";
import type { ReactNode } from "react";
import { t } from "../../i18n";

export type CompareRow = { key: string; name: ReactNode; note?: ReactNode; now: string; before?: string; change?: Change };

/** One line per thing: now, before, and how it moved. On phones "before" moves under "now", so nothing scrolls sideways. */
export function CompareTable({ of, rows, compared }: { of: string; rows: CompareRow[]; compared: boolean }) {
  if (rows.length === 0) return <p className="ink-muted">{t("ยังไม่มียอดขายในช่วงนี้")}</p>;
  return (
    <table className="cmp">
      <thead><tr><th scope="col">{of}</th><th scope="col" className="r">{t("ช่วงนี้")}</th>{compared && <><th scope="col" className="r cmp__before">{t("ช่วงเทียบ")}</th><th scope="col" className="r">{t("เปลี่ยนแปลง")}</th></>}</tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.key}>
          <th scope="row">{r.name}{r.note && <span className="cmp__note">{r.note}</span>}</th>
          <td className="r">{r.now}{compared && <span className="cmp__note cmp__under">{t("เทียบ {0}", r.before ?? "–")}</span>}</td>
          {compared && <><td className="r cmp__before">{r.before ?? "–"}</td><td className="r">{r.change && <Delta change={r.change} />}</td></>}
        </tr>
      ))}</tbody>
    </table>
  );
}
