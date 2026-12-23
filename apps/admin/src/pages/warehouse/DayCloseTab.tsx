import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useBranches } from "./shared";
import { t } from "../../i18n";

export function DayCloseTab() {
  const qc = useQueryClient();
  const branches = useBranches();
  const stock = useQuery({ queryKey: ["stock", "dayclose"], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/stock", { params: { query: { tracked_only: true } } })) });
  const [branch, setBranch] = useState("");
  const [sold, setSold] = useState<Record<string, string>>({});
  const code = branch || branches.data?.[0]?.code || "";
  const rows = (stock.data ?? []).filter((r) => r.track_stock);
  const save = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/branches/{code}/day-close", {
      params: { path: { code } },
      body: { branch: code, lines: Object.entries(sold).filter(([, v]) => Number(v) > 0).map(([sku, v]) => ({ sku, sold: Number(v) })) },
    })),
    onSuccess: () => { setSold({}); for (const k of ["stock", "report", "summary", "todo"]) void qc.invalidateQueries({ queryKey: [k] }); },
  });
  return (
    <form className="apanel" style={{ maxWidth: 820 }} onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
      <h2>{t("ปิดยอดขายหน้าร้านประจำวัน")}</h2>
      <p className="sm ink-muted">{t("กรอกจำนวนที่ขายหน้าร้านของแต่ละรายการวันนี้ ระบบจะตัดออกจากสต็อกของสาขานั้น คำสั่งซื้อออนไลน์ที่จองไว้แล้วจะไม่ถูกตัด")}</p>
      <div className="mh-field"><label className="mh-label" htmlFor="dcb">{t("สาขา")}</label>
        <select className="mh-select" id="dcb" value={code} onChange={(e) => { setBranch(e.target.value); setSold({}); }}>
          {branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
      </div>
      <div className="mh-tablewrap" style={{ maxHeight: 420, overflowY: "auto" }}>
        <table className="mh-table">
          <thead><tr><th>{t("รายการ")}</th><th className="r">{t("ว่าง (ขายได้)")}</th><th className="r">{t("ขายหน้าร้านวันนี้")}</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const lvl = r.levels.find((l) => l.branch === code);
              return (
                <tr key={r.sku}>
                  <td className="wrap">{r.product_name} ({r.variant_label})</td>
                  <td className="r">{lvl?.available ?? 0}</td>
                  <td className="r"><input className="mh-input num" aria-label={t("ขายหน้าร้าน {0} {1}", r.product_name, r.variant_label)} inputMode="numeric" style={{ width: 100 }}
                    value={sold[r.sku] ?? ""} onChange={(e) => setSold({ ...sold, [r.sku]: e.target.value })} /></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={3} className="ink-muted">{t("ยังไม่มีสินค้าที่เปิดนับสต็อก")}</td></tr>}
          </tbody>
        </table>
      </div>
      <ErrorNotice error={save.error} />
      {save.isSuccess && <div className="notice notice--ok" role="status"><p>{t("ตัดยอดขายหน้าร้านแล้ว")}</p></div>}
      <button className="mh-btn mh-btn--primary" type="submit" disabled={save.isPending || !Object.values(sold).some((v) => Number(v) > 0)} style={{ marginTop: 12 }}>
        {save.isPending ? t("กำลังบันทึก…") : t("ปิดยอดวันนี้")}
      </button>
    </form>
  );
}
