import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "../../components/EmptyState";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { showDate, t } from "../../i18n";

/** Every slip, newest first. Opening one goes to its own page. */
export function DocumentsTab() {
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const docs = useQuery({
    queryKey: ["documents", kind, status],
    queryFn: async () => unwrap(await api.GET("/api/admin/inventory/documents", { params: { query: { kind: kind || undefined, status: status || undefined, limit: 100 } } })),
  });
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="toolbar">
        <select className="mh-select" aria-label={t("ประเภทเอกสาร")} style={{ width: "auto" }} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">{t("ทุกประเภท")}</option><option value="receipt">{t("ใบรับสินค้า (IN)")}</option><option value="transfer">{t("ใบส่งสินค้า (TR)")}</option><option value="return">{t("ใบคืนสินค้า (RT)")}</option><option value="count">{t("ใบนับสต็อก (CNT)")}</option>
        </select>
        <select className="mh-select" aria-label={t("สถานะ")} style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t("ทุกสถานะ")}</option><option value="sent">{t("กำลังส่ง / รอรับ")}</option><option value="sent_back">{t("กำลังส่งคืน")}</option>
          <option value="received_full">{t("รับครบ")}</option><option value="received_partial">{t("รับบางส่วน")}</option><option value="received_none">{t("ไม่รับทั้งหมด")}</option>
          <option value="cancelled">{t("ยกเลิก##status")}</option><option value="closed">{t("รับคืนแล้ว")}</option><option value="posted">{t("บันทึกแล้ว")}</option>
        </select>
      </div>
      <ErrorNotice error={docs.error} />
      <div className="mh-tablewrap">
        <table className="mh-table">
          <thead><tr><th>{t("เลขที่")}</th><th>{t("ประเภท")}</th><th>{t("จาก → ไป")}</th><th>{t("สถานะ")}</th><th>{t("วันที่")}</th></tr></thead>
          <tbody>
            {docs.data?.map((d) => (
              <tr key={d.number}>
                <td><Link className="mh-code link" to={`/warehouse/documents/${d.number}`}>{d.number}</Link>{d.overdue && <span className="mh-status mh-status--wait" data-glyph="!" style={{ marginLeft: 8 }}>{t("ค้างเกิน 24 ชม.")}</span>}</td>
                <td>{d.kind_label}</td>
                <td className="wrap">{d.from_branch ?? d.source ?? "—"} → {d.to_branch ?? "—"}</td>
                <td className="wrap">{d.status_label}</td>
                <td className="xs">{showDate(d.created_at)}</td>
              </tr>
            ))}
            {docs.data?.length === 0 && <tr><td colSpan={5}><EmptyState title={t("ยังไม่มีเอกสาร")} hint={t("กด “สร้างเอกสาร” ด้านบนเพื่อรับของเข้าคลังกลาง ส่งของไปสาขา หรือรับของคืน เอกสารทุกใบจะมารวมกันที่นี่")} /></td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
