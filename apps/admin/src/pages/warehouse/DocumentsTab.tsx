import { CardTable } from "../../components/CardTable";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DOC_KINDS, DOC_STATUSES } from "../../lib/options";
import { Options } from "../../components/Options";
import { KEY } from "../../lib/queries";
import { EmptyState } from "../../components/EmptyState";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { showDate, t, label } from "../../i18n";

/** Every slip, newest first. Opening one goes to its own page. */
export function DocumentsTab() {
  const [params, setParams] = useSearchParams();
  const arriving = params.get("arriving") === "1";
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const docs = useQuery({
    queryKey: [KEY.documents, kind, status, arriving],
    queryFn: async () => unwrap(await api.GET("/api/admin/inventory/documents", { params: { query: { kind: kind || undefined, status: status || undefined, arriving: arriving || undefined, limit: 100 } } })),
  });
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="toolbar">
        <select className="mh-select" aria-label={t("ประเภทเอกสาร")} style={{ width: "auto" }} value={kind} onChange={(e) => setKind(e.target.value)}>
          <Options all={t("ทุกประเภท")} items={DOC_KINDS} />
        </select>
        <select className="mh-select" aria-label={t("สถานะ")} style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <Options all={t("ทุกสถานะ")} items={DOC_STATUSES} />
        </select>
        <button type="button" className="mh-chip" aria-pressed={arriving} onClick={() => setParams(arriving ? { tab: "docs" } : { tab: "docs", arriving: "1" })}>{t("รอรับของ")}</button>
      </div>
      <ErrorNotice error={docs.error} />
      <CardTable>
          <thead><tr><th>{t("เลขที่")}</th><th>{t("ประเภท")}</th><th>{t("จาก → ไป")}</th><th>{t("สถานะ")}</th><th>{t("วันที่")}</th></tr></thead>
          <tbody>
            {docs.data?.map((d) => (
              <tr key={d.number}>
                <td><Link className="mh-code link" to={`/warehouse/documents/${d.number}`}>{d.number}</Link>{d.overdue && <span className="mh-status mh-status--wait" data-glyph="!" style={{ marginLeft: 8 }}>{t("ค้างเกิน 24 ชม.")}</span>}</td>
                <td>{label("DocKind", d.kind)}</td>
                <td className="wrap">{d.from_branch_name ?? d.source ?? "—"} → {d.to_branch_name ?? "—"}</td>
                <td className="wrap">{label("DocStatus", d.status)}</td>
                <td className="xs">{showDate(d.created_at)}</td>
              </tr>
            ))}
            {docs.data?.length === 0 && <tr><td colSpan={5}><EmptyState title={t("ยังไม่มีเอกสาร")} hint={t("กด “สร้างเอกสาร” ด้านบนเพื่อรับของเข้าคลังกลาง ส่งของไปสาขา หรือรับของคืน เอกสารทุกใบจะมารวมกันที่นี่")} /></td></tr>}
          </tbody>
        </CardTable>
    </div>
  );
}
