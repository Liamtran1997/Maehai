import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { CountSheet } from "./CountSheet";
import { useBranches } from "./shared";
import { showDate, t } from "../../i18n";

export function CountsTab() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const branches = useBranches();
  const [branch, setBranch] = useState("");
  const [params] = useSearchParams();
  const [open, setOpen] = useState<string | null>(params.get("open"));     // the stock page starts a count and links here
  const counts = useQuery({ queryKey: ["counts"], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/documents", { params: { query: { kind: "count", limit: 50 } } })) });
  const detail = useQuery({
    queryKey: ["document", open], enabled: !!open,
    queryFn: async () => unwrap(await api.GET("/api/admin/inventory/documents/{number}", { params: { path: { number: open! } } })),
  });
  const refresh = () => { for (const k of ["counts", "document", "stock", "materials", "report", "summary", "todo"]) void qc.invalidateQueries({ queryKey: [k] }); };
  const start = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts", { body: { branch: branch || branches.data?.[0]?.code || "", skus: [], material_codes: [], note: "" } })),
    onSuccess: (d) => { setOpen(d.number); refresh(); },
  });
  return (
    <div className="cols cols--2-1" style={{ alignItems: "start" }}>
      <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
        {can("inventory.adjust") && (
          <div className="mh-row" style={{ gap: 8 }}>
            <select className="mh-select" aria-label={t("สาขาที่จะนับ")} style={{ width: "auto" }} value={branch || branches.data?.[0]?.code || ""} onChange={(e) => setBranch(e.target.value)}>
              {branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
            <button className="mh-btn mh-btn--primary mh-btn--sm" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? t("กำลังเปิด…") : t("เริ่มนับสต็อก")}</button>
          </div>
        )}
        <ErrorNotice error={start.error ?? counts.error} />
        <div className="mh-tablewrap">
          <table className="mh-table">
            <thead><tr><th>{t("เลขที่")}</th><th>{t("สาขา")}</th><th>{t("สถานะ")}</th><th>{t("วันที่")}</th></tr></thead>
            <tbody>
              {counts.data?.map((d) => (
                <tr key={d.number} className={d.number === open ? "sel" : ""} onClick={() => setOpen(d.number)} style={{ cursor: "pointer" }}>
                  <td><span className="mh-code">{d.number}</span></td>
                  <td>{d.to_branch ?? "—"}</td>
                  <td className="wrap">{d.status_label}</td>
                  <td className="xs">{showDate(d.created_at)}</td>
                </tr>
              ))}
              {counts.data?.length === 0 && <tr><td colSpan={4} className="ink-muted">{t("ยังไม่มีการนับ")}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        {detail.data?.kind === "count" ? <CountSheet doc={detail.data} onDone={refresh} onClose={() => setOpen(null)} /> : (
          <div className="apanel"><p className="ink-muted">{t("เริ่มนับหรือเลือกใบนับจากรายการ")}</p></div>
        )}
      </div>
    </div>
  );
}
