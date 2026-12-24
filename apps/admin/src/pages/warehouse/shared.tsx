import { useQuery } from "@tanstack/react-query";
import { formatTHB } from "@maehai/ui";
import { api, bahtToSatang, unwrap } from "../../lib/api";
import { t } from "../../i18n";

export function useBranches() {
  return useQuery({ queryKey: ["branches"], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/branches")) });
}

export function useStockItems() {
  return useQuery({ queryKey: ["stock", ""], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/stock", { params: { query: {} } })) });
}

export function useMaterials() {
  return useQuery({ queryKey: ["materials"], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/materials", { params: { query: {} } })) });
}

export function useSources() {
  return useQuery({ queryKey: ["sources"], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/sources", { params: { query: { include_hidden: true } } })) });
}

/** Lines of a slip: a tracked size or a material, a quantity, and (receipts only) a unit cost. */
export function LineBuilder({ lines, onChange, items, withCost }: {
  lines: Line[]; onChange: (l: Line[]) => void; items: { value: string; label: string }[]; withCost?: boolean;
}) {
  const set = (i: number, patch: Partial<Line>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {lines.map((l, i) => (
        <div key={i} className="mh-row" style={{ gap: 8, flexWrap: withCost ? "wrap" : "nowrap" }}>
          <select className="mh-select" aria-label={t("รายการที่ {0}", i + 1)} style={{ flex: withCost ? "1 1 200px" : 1, minWidth: 0 }} value={l.item} onChange={(e) => set(i, { item: e.target.value })}>
            <option value="">{t("— เลือกรายการ —")}</option>
            {items.map((it) => <option key={it.value} value={it.value}>{it.label}</option>)}
          </select>
          <input className="mh-input num" aria-label={t("จำนวนที่ {0}", i + 1)} inputMode="decimal" placeholder={t("จำนวน")} style={{ width: 110 }} value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} />
          {withCost && <input className="mh-input num" aria-label={t("ราคาต่อหน่วย (บาท) {0}", i + 1)} inputMode="decimal" placeholder={t("บาท/หน่วย")} style={{ width: 110 }} value={l.cost} onChange={(e) => set(i, { cost: e.target.value })} />}
          {withCost && <span className="xs num ink-muted" style={{ width: 90, textAlign: "right" }}>{lineTotal(l)}</span>}
          <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => onChange(lines.filter((_, j) => j !== i))}>{t("ลบ")}</button>
        </div>
      ))}
      <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" style={{ justifySelf: "start" }} onClick={() => onChange([...lines, { item: "", quantity: "", cost: "" }])}>{t("+ เพิ่มรายการ")}</button>
    </div>
  );
}

/** "฿1,250.00" once a line has a quantity and a unit price, so a slip of the finger shows. */
function lineTotal(l: Line): string {
  const cost = bahtToSatang(l.cost), qty = Number(l.quantity);
  return cost === null || !(qty > 0) ? "" : formatTHB(Math.round(cost * qty));
}

/** Baht typed by staff to satang; empty is allowed, nonsense is not. */
function unitCost(text: string): number | null {
  if (!text.trim()) return null;
  const satang = bahtToSatang(text);
  if (satang === null) throw new Error(t("ราคาต่อหน่วยไม่ถูกต้อง ใส่เป็นบาท เช่น 60 หรือ 60.50"));
  return satang;
}

/** Turn the builder's lines into the API shape. Sizes are sent by SKU, materials by code. */
export function toApiLines(lines: Line[], withCost: boolean) {
  return lines.filter((l) => l.item).map((l) => {
    const [kind, key] = [l.item.slice(0, 2), l.item.slice(2)];
    return {
      sku: kind === "p:" ? key : null,
      material_code: kind === "m:" ? key : null,
      quantity: l.quantity.trim(),
      unit_cost_satang: withCost ? unitCost(l.cost) : null,
    };
  });
}

/** Hidden products can only be sent back, so other slips leave them out. */
export function itemOptions(stock: StockRow[] | undefined, mats: MatRow[] | undefined, withHidden = false) {
  return [
    ...(stock ?? []).filter((r) => r.track_stock && (withHidden || !r.is_hidden)).map((r) => ({ value: `p:${r.sku}`, label: `${r.product_name} (${r.variant_label})${r.is_hidden ? t(" (ซ่อนอยู่)") : ""}` })),
    ...(mats ?? []).map((m) => ({ value: `m:${m.code}`, label: `${m.name} · ${m.unit}` })),
  ];
}

export function Created({ number }: { number: string | null }) {
  if (!number) return null;
  return <div className="notice notice--ok" role="status"><p>{t("บันทึกแล้ว เลขที่")} {number}</p></div>;
}

/** Why something is written off. "other" needs a note. */
export const WASTE_KINDS = [
  { v: "expired", l: t("หมดอายุ") },
  { v: "damaged", l: t("แตก/เสียหาย") },
  { v: "sample", l: t("ชิม/ตัวอย่าง") },
  { v: "internal", l: t("ใช้ในร้าน") },
  { v: "other", l: t("อื่นๆ") },
];

export const REFUSE = [
  { v: "damaged", l: t("ชำรุด") },
  { v: "wrong", l: t("ไม่ตรงรายการ") },
  { v: "other", l: t("อื่นๆ") },
  { v: "missing", l: t("ขาด (หายระหว่างทาง)") },
];

export type StockRow = { sku: string; product_name: string; variant_label: string; track_stock: boolean; is_hidden: boolean };

export type MatRow = { code: string; name: string; kind: string; kind_label: string; unit: string; low_stock_threshold: string | null; note: string; is_active: boolean; in_use: boolean };

export type Line = { item: string; quantity: string; cost: string };

export type DocLine = { id: number; name: string; unit: string; sent: string; received: string | null; refused: string; missing: string; refuse_reason: string; refuse_note: string; unit_cost_satang: number | null };

export type FullDoc = NonNullable<Awaited<ReturnType<typeof getDoc>>>;

export async function getDoc(number: string) {
  return unwrap(await api.GET("/api/admin/inventory/documents/{number}", { params: { path: { number } } }));
}
