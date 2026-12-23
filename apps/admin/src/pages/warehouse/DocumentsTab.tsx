import { formatThaiDate } from "@maehai/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "../../components/EmptyState";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";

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
        <select className="mh-select" aria-label="ประเภทเอกสาร" style={{ width: "auto" }} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">ทุกประเภท</option><option value="receipt">ใบรับสินค้า (IN)</option><option value="transfer">ใบส่งสินค้า (TR)</option><option value="return">ใบคืนสินค้า (RT)</option><option value="count">ใบนับสต็อก (CNT)</option>
        </select>
        <select className="mh-select" aria-label="สถานะ" style={{ width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">ทุกสถานะ</option><option value="sent">กำลังส่ง / รอรับ</option><option value="sent_back">กำลังส่งคืน</option>
          <option value="received_full">รับครบ</option><option value="received_partial">รับบางส่วน</option><option value="received_none">ไม่รับทั้งหมด</option>
          <option value="cancelled">ยกเลิก</option><option value="closed">รับคืนแล้ว</option><option value="posted">บันทึกแล้ว</option>
        </select>
      </div>
      <ErrorNotice error={docs.error} />
      <div className="mh-tablewrap">
        <table className="mh-table">
          <thead><tr><th>เลขที่</th><th>ประเภท</th><th>จาก → ไป</th><th>สถานะ</th><th>วันที่</th></tr></thead>
          <tbody>
            {docs.data?.map((d) => (
              <tr key={d.number}>
                <td><Link className="mh-code link" to={`/warehouse/documents/${d.number}`}>{d.number}</Link>{d.overdue && <span className="mh-status mh-status--wait" data-glyph="!" style={{ marginLeft: 8 }}>ค้างเกิน 24 ชม.</span>}</td>
                <td>{d.kind_label}</td>
                <td className="wrap">{d.from_branch ?? d.source ?? "—"} → {d.to_branch ?? "—"}</td>
                <td className="wrap">{d.status_label}</td>
                <td className="xs">{formatThaiDate(d.created_at)}</td>
              </tr>
            ))}
            {docs.data?.length === 0 && <tr><td colSpan={5}><EmptyState title="ยังไม่มีเอกสาร" hint="กด “สร้างเอกสาร” ด้านบนเพื่อรับของเข้าคลังกลาง ส่งของไปสาขา หรือรับของคืน เอกสารทุกใบจะมารวมกันที่นี่" /></td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
