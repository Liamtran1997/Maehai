import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** A table that becomes one card per row on phones, so nothing is scrolled out of view sideways. Write it as usual, with a <thead>:
 * each cell gets the title of its column as its label. The first cell is the title of the card, unless it is a field to fill in; a last cell with buttons has no label. */
export function CardTable({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const ref = useRef<HTMLTableElement>(null);
  useLayoutEffect(() => {
    const table = ref.current!;
    const titles = [...(table.tHead?.rows[0]?.cells ?? [])].map((h) => h.textContent?.trim() ?? "");
    for (const row of [...table.tBodies].flatMap((b) => [...b.rows])) {
      const cells = [...row.cells];
      cells.forEach((c, i) => {
        const buttons = i === cells.length - 1 && c.querySelector(".mh-btn");
        const title = i === 0 && !c.querySelector("input, select");
        c.dataset.label = title || buttons || c.colSpan > 1 ? "" : titles[i] ?? "";
        c.setAttribute("role", "cell");           // laid out as blocks, browsers would stop calling it a table
      });
      row.setAttribute("role", "row");
    }
  });
  return <div className="mh-tablewrap mh-tablewrap--cards" style={style}><table className="mh-table" role="table" ref={ref}>{children}</table></div>;
}
