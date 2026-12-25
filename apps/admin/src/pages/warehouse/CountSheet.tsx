import { reveal } from "../../lib/reveal";
import { DocStatus, Perm, Role } from "@maehai/api-client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { type FullDoc } from "./shared";
import { confirmLeave, useUnsaved } from "../../lib/unsaved";
import { unitText, t, label } from "../../i18n";

export function CountSheet({ doc, onDone, onClose }: { doc: FullDoc; onDone: () => void; onClose: () => void }) {
  const { can, user } = useAuth();
  const approver = can(Perm.INVENTORY_APPROVE);
  const counting = doc.status === DocStatus.COUNTING;
  const [values, setValues] = useState<Record<number, string>>({});
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [saved, setSaved] = useState("{}");
  useUnsaved(counting && JSON.stringify(values) !== saved);
  const record = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.PUT("/api/admin/inventory/counts/{number}/lines", {
      params: { path: { number: doc.number } },
      body: { lines: Object.entries(values).filter(([, v]) => v.trim() !== "").map(([id, v]) => ({ line_id: Number(id), counted: v.trim() })) },
    })),
    onSuccess: () => { setSaved(JSON.stringify(values)); setResult(t("บันทึกการนับแล้ว")); onDone(); },
  });
  const submit = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts/{number}/submit", { params: { path: { number: doc.number } } })),
    onSuccess: (d) => { setResult(d.status === DocStatus.POSTED ? t("ปรับสต็อกตามที่นับแล้ว") : t("ส่งให้ผู้จัดการอนุมัติแล้ว เพราะเกินวงเงินของสาขาวันนี้ สต็อกยังไม่เปลี่ยน")); onDone(); },
  });
  const approve = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts/{number}/approve", { params: { path: { number: doc.number } } })),
    onSuccess: () => { setResult(t("อนุมัติและปรับสต็อกแล้ว")); onDone(); },
  });
  const reject = useMutation({ meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/counts/{number}/reject", { params: { path: { number: doc.number } }, body: { reason } })),
    onSuccess: () => { setResult(t("ส่งกลับไปนับใหม่แล้ว")); setReason(""); onDone(); },
  });
  const pending = doc.status === DocStatus.PENDING_APPROVAL;
  const own = doc.created_by === user?.username && user?.role !== Role.OWNER;      // the server refuses it too
  return (
    <section ref={reveal} className="apanel">
      <div className="apanel-head"><h2>{doc.number}</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { if (confirmLeave()) onClose(); }}>{t("ปิด")}</button></div>
      <p className="sm">{doc.to_branch_name ?? "—"} · <b>{label("DocStatus", doc.status)}</b></p>
      {doc.review_note && <p className="xs">{t("ส่งกลับเพราะ:")} {doc.review_note}</p>}
      <div className="mh-tablewrap" style={{ border: 0, maxHeight: 420, overflowY: "auto" }}>
        <table className="mh-table">
          <thead><tr><th>{t("รายการ")}</th><th className="r">{t("นับได้")}</th>{approver && <><th className="r">{t("ระบบคิดว่ามี")}</th><th className="r">{t("ต่าง")}</th></>}</tr></thead>
          <tbody>
            {doc.lines.map((l) => (
              <tr key={l.id}>
                <td className="wrap">{l.name} <span className="xs ink-muted">{unitText(l.unit)}</span></td>
                <td className="r">
                  {counting ? (
                    <input className="mh-input num" aria-label={t("นับ {0}", l.name)} inputMode="decimal" style={{ width: 100 }}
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
          <button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={record.isPending || !Object.values(values).some((v) => v.trim())} onClick={() => record.mutate()}>{t("บันทึกการนับ")}</button>
          <button className="mh-btn mh-btn--primary mh-btn--sm" disabled={submit.isPending} onClick={() => submit.mutate()}>{t("ส่งตรวจ / ปิดการนับ")}</button>
        </div>
      )}
      {pending && approver && (
        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          {own && <p className="sm">{t("คุณเป็นคนเริ่มใบนี้ ต้องให้เจ้าของร้านหรือผู้จัดการคนอื่นอนุมัติ")}</p>}
          <button className="mh-btn mh-btn--primary" disabled={approve.isPending || own} onClick={() => approve.mutate()}>{t("อนุมัติและปรับสต็อก")}</button>
          <div className="mh-row" style={{ gap: 8 }}>
            <input className="mh-input" aria-label={t("เหตุผลที่ส่งกลับไปนับ")} placeholder={t("เหตุผลที่ส่งกลับไปนับใหม่")} value={reason} onChange={(e) => setReason(e.target.value)} style={{ flex: 1 }} />
            <button className="mh-btn mh-btn--secondary" disabled={reject.isPending || !reason.trim()} onClick={() => reject.mutate()}>{t("ส่งกลับไปนับ")}</button>
          </div>
        </div>
      )}
      {counting && <p className="xs ink-muted">{t("ผลต่างเล็กน้อยปรับให้ทันที ถ้าเกินวงเงินของสาขาต่อวันต้องให้ผู้จัดการอนุมัติ")}</p>}
    </section>
  );
}
