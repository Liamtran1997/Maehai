import { DocKind, Perm } from "@maehai/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BusyButton } from "../../components/BusyButton";
import { KEY, STOCK_KEYS, useRefresh } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { CountSheet } from "./CountSheet";
import { useBranches } from "./shared";
import { showDate, t, label } from "../../i18n";
import { confirmLeave } from "../../lib/unsaved";

export function CountsTab() {
  const reload = useRefresh();
  const { can } = useAuth();
  const branches = useBranches();
  const [branch, setBranch] = useState("");
  const [params] = useSearchParams();
  const [open, setOpen] = useState<string | null>(params.get("open"));     // the stock page starts a count and links here
  const counts = useQuery({ queryKey: [KEY.counts], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/documents", { params: { query: { kind: DocKind.COUNT, limit: 50 } } })) });
  const detail = useQuery({
    queryKey: [KEY.document, open], enabled: !!open,
    queryFn: async () => unwrap(await api.GET("/api/admin/inventory/documents/{number}", { params: { path: { number: open! } } })),
  });
  const refresh = () => reload(...STOCK_KEYS);
  const start = useMutation({ meta: { done: t("เปิดใบนับแล้ว") },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts", { body: { branch: branch || branches.data?.[0]?.code || "", skus: [], material_codes: [], note: "" } })),
    onSuccess: (d) => { setOpen(d.number); refresh(); },
  });
  return (
    <div className="cols cols--2-1" style={{ alignItems: "start" }}>
      <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
        {can(Perm.INVENTORY_ADJUST) && (
          <div className="mh-row" style={{ gap: 8 }}>
            <select className="mh-select" aria-label={t("สาขาที่จะนับ")} style={{ width: "auto" }} value={branch || branches.data?.[0]?.code || ""} onChange={(e) => setBranch(e.target.value)}>
              {branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
            <BusyButton busy={start.isPending} small busyText={t("กำลังเปิด…")} onClick={() => start.mutate()} type="button">{t("เริ่มนับสต็อก")}</BusyButton>
          </div>
        )}
        <ErrorNotice error={start.error ?? counts.error} />
        <div className="mh-tablewrap">
          <table className="mh-table">
            <thead><tr><th>{t("เลขที่")}</th><th>{t("สาขา")}</th><th>{t("สถานะ")}</th><th>{t("วันที่")}</th></tr></thead>
            <tbody>
              {counts.data?.map((d) => (
                <tr key={d.number} className={d.number === open ? "sel" : ""} onClick={() => { if (d.number !== open && confirmLeave()) setOpen(d.number); }} style={{ cursor: "pointer" }}>
                  <td><span className="mh-code">{d.number}</span></td>
                  <td>{d.to_branch ?? "—"}</td>
                  <td className="wrap">{label("DocStatus", d.status)}</td>
                  <td className="xs">{showDate(d.created_at)}</td>
                </tr>
              ))}
              {counts.data?.length === 0 && <tr><td colSpan={4} className="ink-muted">{t("ยังไม่มีการนับ")}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        {detail.data?.kind === DocKind.COUNT ? <CountSheet key={detail.data.number} doc={detail.data} onDone={refresh} onClose={() => setOpen(null)} /> : (
          <div className="apanel"><p className="ink-muted">{t("เริ่มนับหรือเลือกใบนับจากรายการ")}</p></div>
        )}
      </div>
    </div>
  );
}
