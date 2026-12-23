import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { type FullDoc } from "./shared";

export function CountSheet({ doc, onDone, onClose }: { doc: FullDoc; onDone: () => void; onClose: () => void }) {
  const { can } = useAuth();
  const approver = can("inventory.approve");
  const counting = doc.status === "counting";
  const [values, setValues] = useState<Record<number, string>>({});
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const record = useMutation({
    mutationFn: async () => unwrap(await api.PUT("/api/admin/inventory/counts/{number}/lines", {
      params: { path: { number: doc.number } },
      body: { lines: Object.entries(values).filter(([, v]) => v.trim() !== "").map(([id, v]) => ({ line_id: Number(id), counted: v.trim() })) },
    })),
    onSuccess: () => { setResult("บันทึกการนับแล้ว"); onDone(); },
  });
  const submit = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts/{number}/submit", { params: { path: { number: doc.number } } })),
    onSuccess: (d) => { setResult(d.status === "posted" ? "ปรับสต็อกตามที่นับแล้ว" : "ส่งให้ผู้จัดการอนุมัติ เพราะผลต่างเกิน 20 ชิ้น"); onDone(); },
  });
  const approve = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts/{number}/approve", { params: { path: { number: doc.number } } })),
    onSuccess: () => { setResult("อนุมัติและปรับสต็อกแล้ว"); onDone(); },
  });
  const reject = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts/{number}/reject", { params: { path: { number: doc.number } }, body: { reason } })),
    onSuccess: () => { setResult("ส่งกลับไปนับใหม่แล้ว"); setReason(""); onDone(); },
  });
  const pending = doc.status === "pending_approval";
  return (
    <section className="apanel">
      <div className="apanel-head"><h2>{doc.number}</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={onClose}>ปิด</button></div>
      <p className="sm">{doc.to_branch} · <b>{doc.status_label}</b></p>
      {doc.review_note && <p className="xs">ส่งกลับเพราะ: {doc.review_note}</p>}
      <div className="mh-tablewrap" style={{ border: 0, maxHeight: 420, overflowY: "auto" }}>
        <table className="mh-table">
          <thead><tr><th>รายการ</th><th className="r">นับได้</th>{approver && <><th className="r">ระบบคิดว่ามี</th><th className="r">ต่าง</th></>}</tr></thead>
          <tbody>
            {doc.lines.map((l) => (
              <tr key={l.id}>
                <td className="wrap">{l.name} <span className="xs ink-muted">{l.unit}</span></td>
                <td className="r">
                  {counting ? (
                    <input className="mh-input num" aria-label={`นับ ${l.name}`} inputMode="decimal" style={{ width: 100 }}
                      placeholder={l.counted ?? ""} value={values[l.id] ?? ""} onChange={(e) => setValues({ ...values, [l.id]: e.target.value })} />
                  ) : (l.counted ?? "—")}
                </td>
                {approver && <><td className="r">{l.expected ?? "—"}</td><td className="r">{l.variance ?? "—"}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result && <div className="notice notice--ok" role="status"><p>{result}</p></div>}
      <ErrorNotice error={record.error ?? submit.error ?? approve.error ?? reject.error} />
      {counting && (
        <div className="mh-row" style={{ gap: 8, marginTop: 12 }}>
          <button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={record.isPending || !Object.values(values).some((v) => v.trim())} onClick={() => record.mutate()}>บันทึกการนับ</button>
          <button className="mh-btn mh-btn--primary mh-btn--sm" disabled={submit.isPending} onClick={() => submit.mutate()}>ส่งตรวจ / ปิดการนับ</button>
        </div>
      )}
      {pending && approver && (
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          <button className="mh-btn mh-btn--primary" disabled={approve.isPending} onClick={() => approve.mutate()}>อนุมัติและปรับสต็อก</button>
          <div className="mh-row" style={{ gap: 8 }}>
            <input className="mh-input" aria-label="เหตุผลที่ส่งกลับไปนับ" placeholder="เหตุผลที่ส่งกลับไปนับใหม่" value={reason} onChange={(e) => setReason(e.target.value)} style={{ flex: 1 }} />
            <button className="mh-btn mh-btn--secondary" disabled={reject.isPending || !reason.trim()} onClick={() => reject.mutate()}>ส่งกลับไปนับ</button>
          </div>
        </div>
      )}
      {counting && <p className="xs ink-muted">ผลต่างรวมไม่เกิน 20 ชิ้นปรับให้ทันที มากกว่านั้นต้องให้ผู้จัดการอนุมัติ</p>}
    </section>
  );
}
