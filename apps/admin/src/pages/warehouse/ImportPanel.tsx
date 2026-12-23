import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";

type Preview = NonNullable<Awaited<ReturnType<typeof previewCsv>>>;
async function previewCsv(csv: string) {
  return unwrap(await api.POST("/api/admin/inventory/import/preview", { body: { csv } }));
}

/** Opening stock from a CSV: download the template, fill it in, check it, then apply. Nothing is written until "ยืนยัน". */
export function ImportPanel({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<{ rows: number; changed: number } | null>(null);

  const preview = useMutation({ mutationFn: (csv: string) => previewCsv(csv) });
  const apply = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/import/apply", { body: { csv: text! } })),
    onSuccess: (r) => { setResult(r); onDone(); },
  });
  const download = useMutation({
    mutationFn: async () => {
      const t = unwrap(await api.GET("/api/admin/inventory/import/template"));
      const url = URL.createObjectURL(new Blob([t.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = t.filename; a.click();
      URL.revokeObjectURL(url);
    },
  });

  const onFile = async (file: File | undefined) => {
    setResult(null); apply.reset();
    if (!file) return;
    const csv = await file.text();
    setText(csv); setFileName(file.name);
    preview.mutate(csv);
  };
  const p: Preview | undefined = preview.data;
  const shown = p ? [...p.rows.filter((r) => r.errors.length), ...p.rows.filter((r) => !r.errors.length)].slice(0, 200) : [];

  return (
    <section className="apanel">
      <div className="apanel-head"><h2>นำเข้าสต็อกจากไฟล์ CSV</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={onClose}>ปิด</button></div>
      <ol className="sm" style={{ paddingLeft: 20, display: "grid", gap: 4 }}>
        <li>ดาวน์โหลดไฟล์ตัวอย่าง (มีทุกสินค้าและทุกสาขา พร้อมตัวเลขปัจจุบัน)</li>
        <li>เปิดด้วย Excel แล้วกรอก <code>tracking</code> เป็น <code>stock</code> (นับสต็อก) หรือ <code>none</code> (ไม่นับ), จำนวน <code>on_hand</code>, โควตาออนไลน์ และจุดเตือน (เว้นว่างได้)</li>
        <li>เลือกไฟล์กลับเข้ามา ระบบตรวจให้ก่อน ยังไม่บันทึก</li>
        <li>ไม่มีแถวผิดเลย จึงกด “ยืนยัน” ได้</li>
      </ol>
      <div className="mh-row" style={{ gap: 8 }}>
        <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" disabled={download.isPending} onClick={() => download.mutate()}>ดาวน์โหลดไฟล์ตัวอย่าง</button>
        <label className="mh-btn mh-btn--secondary mh-btn--sm" style={{ cursor: "pointer" }}>
          เลือกไฟล์ CSV
          <input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {fileName && <span className="xs ink-muted">{fileName}</span>}
      </div>
      <ErrorNotice error={download.error ?? preview.error ?? apply.error} />
      {preview.isPending && <p className="ink-muted">กำลังตรวจไฟล์…</p>}
      {p && !result && (
        <>
          <div className={`notice ${p.error_count ? "notice--warn" : "notice--ok"}`} role="status">
            <p>{p.total} แถว · ถูกต้อง {p.ok_count} · ผิด {p.error_count}{p.error_count ? " (แก้ไฟล์แล้วเลือกใหม่)" : ""}</p>
          </div>
          <div className="mh-tablewrap" style={{ maxHeight: 360, overflowY: "auto" }}>
            <table className="mh-table">
              <thead><tr><th>แถว</th><th>สินค้า</th><th>สาขา</th><th>นับ</th><th className="r">มีอยู่</th><th className="r">เปลี่ยน</th><th>ปัญหา</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.line} className={r.errors.length ? "sel" : ""}>
                    <td className="num">{r.line}</td>
                    <td className="wrap"><span className="bold">{r.product_name || "—"}</span><br /><span className="xs ink-muted">{r.variant_label} {r.sku}</span></td>
                    <td>{r.branch_code}</td><td>{r.tracking}</td>
                    <td className="r">{r.on_hand ?? "—"}</td>
                    <td className="r">{r.delta == null ? "—" : r.delta > 0 ? `+${r.delta}` : r.delta}</td>
                    <td className="wrap" style={{ minWidth: 180 }}>{r.errors.length ? r.errors.join(" · ") : <span className="ink-muted">ถูกต้อง</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {p.rows.length > shown.length && <p className="xs ink-muted">แสดง {shown.length} จาก {p.rows.length} แถว (แถวที่ผิดอยู่ก่อน)</p>}
          <button type="button" className="mh-btn mh-btn--primary" disabled={apply.isPending || p.error_count > 0 || p.total === 0} onClick={() => apply.mutate()}>
            {apply.isPending ? "กำลังบันทึก…" : "ยืนยันนำเข้า"}
          </button>
        </>
      )}
      {result && <div className="notice notice--ok" role="status"><p>นำเข้าแล้ว {result.rows} แถว มีการเปลี่ยนแปลง {result.changed} รายการ ดูได้ในประวัติด้านล่าง</p></div>}
    </section>
  );
}
