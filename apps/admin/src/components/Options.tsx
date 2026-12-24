import type { Option } from "../lib/options";

/** The <option>s of a <select>. `all` adds a first, empty choice such as "every status". */
export function Options({ items, all }: { items: readonly Option[]; all?: string }) {
  return (
    <>
      {all !== undefined && <option value="">{all}</option>}
      {items.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
    </>
  );
}
