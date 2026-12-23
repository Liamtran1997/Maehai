import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { today } from "../../lib/datetime";
import { useBranches } from "./shared";

export function ReportTab() {
  const branches = useBranches();
  const [branch, setBranch] = useState("");
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const code = branch || branches.data?.[0]?.code || "";
  const report = useQuery({
    queryKey: ["report", code, from, to],
    enabled: !!code && !!from && !!to,
    queryFn: async () => unwrap(await api.GET("/api/admin/inventory/reports/reconcile", { params: { query: { branch: code, date_from: from, date_to: to } } })),
  });
  const FLOW_LABEL: Record<string, string> = {
    receive: "รับเข้า", transfer_in: "รับโอน", transfer_out: "โอนออก", transfer_cancel: "ยกเลิกส่ง",
    return_in: "รับคืน", return_out: "ส่งคืนคลัง", sale: "ขายออนไลน์", counter_sale: "ขายหน้าร้าน", consume: "เบิกใช้",
    waste: "ของเสีย", count: "นับจริง", opening: "ยอดยกมา", correction: "แก้ไข",
  };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="toolbar">
        <select className="mh-select" aria-label="สาขา" style={{ width: "auto" }} value={code} onChange={(e) => setBranch(e.target.value)}>
          {branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
        <input className="mh-input" type="date" aria-label="จากวันที่" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: "auto" }} />
        <input className="mh-input" type="date" aria-label="ถึงวันที่" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: "auto" }} />
      </div>
      <ErrorNotice error={report.error} />
      {report.data && (
        <>
          <p className="sm">
            {report.data.unbalanced === 0
              ? <span className="mh-status mh-status--done" data-glyph="✓">ยอดตรงทุกรายการ</span>
              : <span className="mh-status mh-status--cancel" data-glyph="✕">มี {report.data.unbalanced} รายการที่ยอดไม่ตรง ต้องตรวจก่อน</span>}
            <span className="xs ink-muted"> · ยอดปลายงวด = ยอดต้นงวด + การเคลื่อนไหวในช่วง และต้องเท่ากับของที่มีจริงในระบบ</span>
          </p>
          <div className="mh-tablewrap">
            <table className="mh-table">
              <thead><tr style={{ whiteSpace: "normal" }}><th>รายการ</th><th className="r">ต้นงวด</th><th>การเคลื่อนไหว</th><th className="r">ปลายงวด</th><th className="r">มีอยู่</th><th className="r">กำลังส่ง (เข้า/ออก)</th><th className="r">หาย</th><th className="r">ทิ้ง</th></tr></thead>
              <tbody>
                {report.data.rows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`}>
                    <td className="wrap"><span className="bold">{r.name}</span><br /><span className="xs ink-muted">{r.unit}</span></td>
                    <td className="r">{r.opening}</td>
                    <td className="wrap xs">{Object.entries(r.flows).filter(([, v]) => v !== "0").map(([k, v]) => `${FLOW_LABEL[k] ?? k} ${v.startsWith("-") ? v : `+${v}`}`).join(" · ") || "—"}</td>
                    <td className="r bold">{r.closing}</td>
                    <td className="r">{r.on_hand}{!r.balanced && <><br /><span className="mh-status mh-status--cancel" data-glyph="✕">ไม่ตรง</span></>}</td>
                    <td className="r">{r.in_transit_in} / {r.in_transit_out}</td>
                    <td className="r">{r.lost}</td>
                    <td className="r">{r.discarded}</td>
                  </tr>
                ))}
                {report.data.rows.length === 0 && <tr><td colSpan={8} className="ink-muted">ยังไม่มีการเคลื่อนไหวในช่วงนี้</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
