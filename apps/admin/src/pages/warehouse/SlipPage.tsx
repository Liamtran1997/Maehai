import { DocKind, DocStatus, Perm, Role } from "@maehai/api-client";
import { formatTHB, formatThaiDate } from "@maehai/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { BusyButton } from "../../components/BusyButton";
import { KEY, STOCK_KEYS, useRefresh } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { REFUSE, useBranches, type DocLine, type FullDoc } from "./shared";
import { useUnsaved } from "../../lib/unsaved";
import { showDate, unitText, t, label } from "../../i18n";

/** One slip (IN-, TR-, RT-): its lines, the counting a branch or the central warehouse does, and the steps it has passed. */
export function SlipPage() {
  const { number = "" } = useParams();
  const reload = useRefresh();
  const { can, user } = useAuth();
  const branches = useBranches();
  const detail = useQuery({
    queryKey: [KEY.document, number],
    queryFn: async () => unwrap(await api.GET("/api/admin/inventory/documents/{number}", { params: { path: { number } } })),
  });
  const refresh = () => reload(...STOCK_KEYS);
  const doc = detail.data;
  if (detail.error) return <div className="notice notice--warn" role="alert"><p>{t("ไม่พบเอกสารนี้ หรือไม่มีสิทธิ์ดูสาขานี้")}</p></div>;
  if (!doc) return <p className="ink-muted">{t("กำลังโหลด…")}</p>;
  const mine = doc.created_by === user?.username;                 // whoever sent it may not also receive it, except the owner
  const blocked = mine && user?.role !== Role.OWNER;
  const receiving = doc.kind === DocKind.TRANSFER && doc.status === DocStatus.SENT && can(Perm.INVENTORY_RECEIVE_TRANSFER) && !blocked;
  const returning = doc.kind === DocKind.RETURN && doc.status === DocStatus.SENT_BACK && can(Perm.INVENTORY_RECEIVE_RETURN) && !blocked;
  const aside = (
    <aside className="slip-aside">
      <section className="panel" aria-labelledby="info-h">
        <h2 id="info-h">{t("ข้อมูลใบ")}</h2>
        <dl className="kv">
          {doc.from_branch && <><dt>{t("จาก##slip")}</dt><dd>{doc.from_branch}</dd></>}
          {doc.to_branch && <><dt>{t("ไป")}</dt><dd><b>{doc.to_branch}</b></dd></>}
          {doc.source && <><dt>{t("แหล่ง")}</dt><dd>{doc.source}</dd></>}
          {doc.vehicle && <><dt>{t("รถ")}</dt><dd>{doc.vehicle}</dd></>}
          {doc.carrier && <><dt>{t("ผู้นำส่ง")}</dt><dd>{doc.carrier}</dd></>}
          {doc.origin && <><dt>{t("ของใบ")}</dt><dd className="mh-code">{doc.origin}</dd></>}
          <dt>{t("สร้างโดย")}</dt><dd>{doc.created_by}</dd>
          <dt>{t("หมายเหตุ")}</dt><dd className="muted">{doc.note || "—"}</dd>
        </dl>
      </section>
      <section className="panel" aria-labelledby="hist-h">
        <h2 id="hist-h">{t("ความเคลื่อนไหว")}</h2>
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12, fontSize: 14 }}>
          <li><b>{t("สร้างใบ")}</b><br /><span className="small muted">{showDate(doc.created_at)} · {doc.created_by}</span></li>
          {doc.sent_at && <li><b>{t("ส่งออก")}</b><br /><span className="small muted">{showDate(doc.sent_at)}</span></li>}
          {doc.closed_at && <li><b>{doc.status === DocStatus.CANCELLED ? t("ยกเลิก##status") : t("ปิดใบ")}</b><br /><span className="small muted">{showDate(doc.closed_at)} · {doc.closed_by}</span>{doc.substitute_reason && <><br /><span className="small">{t("รับแทนสาขา:")} {doc.substitute_reason}</span></>}</li>}
          {doc.cancel_reason && <li><span className="small">{t("เหตุผลที่ยกเลิก:")} {doc.cancel_reason}</span></li>}
        </ol>
      </section>
      {doc.kind === DocKind.TRANSFER && doc.status === DocStatus.SENT && can(Perm.INVENTORY_TRANSFER) && <CancelSlip number={doc.number} onDone={refresh} />}
    </aside>
  );
  return (
    <div className={receiving ? "slip-receiving" : undefined}>
      <Link className="slip-back" to="/warehouse?tab=docs">{t("‹ เอกสาร")}</Link>
      <nav className="crumbs" aria-label={t("ตำแหน่ง##crumbs")}><Link to="/warehouse?tab=docs">{t("คลังสินค้า")}</Link><span aria-hidden="true">›</span><Link to="/warehouse?tab=docs">{t("เอกสาร")}</Link><span aria-hidden="true">›</span><span>{doc.number}</span></nav>
      <div className="page-head">
        <div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <h1>{label("DocKind", doc.kind)} <span className="mh-code" style={{ fontSize: 22 }}>{doc.number}</span></h1>
            <span className={`mh-status ${statusTone(doc.status)}`} data-glyph={statusGlyph(doc.status)}>{label("DocStatus", doc.status)}</span>
          </div>
          <p>{routeLine(doc)}</p>
        </div>
        <div className="actions">
          {doc.kind === DocKind.TRANSFER && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => window.print()}>{t("พิมพ์ใบส่งสินค้า")}</button>}
        </div>
      </div>

      <Steps doc={doc} />
      {blocked && ((doc.status === DocStatus.SENT && can(Perm.INVENTORY_RECEIVE_TRANSFER)) || (doc.status === DocStatus.SENT_BACK && can(Perm.INVENTORY_RECEIVE_RETURN))) && <div className="notice notice--info"><p>{t("คุณเป็นผู้ส่งใบนี้ ต้องให้อีกคนตรวจรับ")}</p></div>}

      {receiving
        ? <ReceiveSlip doc={doc} toName={branches.data?.find((b) => b.code === doc.to_branch)?.name ?? doc.to_branch ?? ""} isSubstitute={user?.role !== Role.BRANCH_MANAGER} onDone={refresh} aside={aside} />
        : returning
          ? <ReceiveReturnSlip doc={doc} needsReason={mine} onDone={refresh} aside={aside} />
          : (
            <div className="slip-grid">
              <section className="panel" aria-labelledby="lines-h">
                <div className="panel-head"><h2 id="lines-h">{t("รายการ")}</h2><span className="small muted">{doc.lines.length} {t("รายการ##count")}</span></div>
                <ReadOnlyLines lines={doc.lines} />
              </section>
              {aside}
            </div>
          )}
      {doc.kind === DocKind.TRANSFER && <PrintSlip doc={doc} />}
    </div>
  );
}

const FINISHED = new Set<string>([DocStatus.RECEIVED_FULL, DocStatus.POSTED, DocStatus.CLOSED]);
const FAILED = new Set<string>([DocStatus.CANCELLED, DocStatus.RECEIVED_NONE]);

const statusTone = (status: string) => (FINISHED.has(status) ? "mh-status--done" : FAILED.has(status) ? "mh-status--cancel" : "mh-status--wait");
const statusGlyph = (status: string) => (FINISHED.has(status) ? "✓" : FAILED.has(status) ? "✕" : "○");

function routeLine(doc: FullDoc) {
  if (doc.kind === DocKind.RECEIPT) return t("แหล่ง {0} → {1}", doc.source ?? "—", doc.to_branch ?? t("คลังกลาง"));
  if (doc.kind === DocKind.TRANSFER) return t("{0} → {1} · ส่งเมื่อ {2}", doc.from_branch ?? "—", doc.to_branch ?? "—", doc.sent_at ? showDate(doc.sent_at) : "—");
  return `${doc.from_branch ?? "—"} → ${doc.to_branch ?? "—"}`;
}

/** The path a slip has travelled, with the step it is on now highlighted. */
function Steps({ doc }: { doc: FullDoc }) {
  const steps: { label: string; state: "done" | "now" | "todo" }[] =
    doc.kind === DocKind.TRANSFER
      ? [{ label: t("ส่งออกจากคลังกลาง"), state: "done" }, { label: t("สาขาตรวจรับ"), state: doc.status === DocStatus.SENT ? "now" : "done" }, { label: t("ปิดใบ"), state: doc.status === DocStatus.SENT ? "todo" : "done" }]
      : doc.kind === DocKind.RETURN
        ? [{ label: t("สาขาส่งคืน"), state: "done" }, { label: t("คลังกลางรับคืน"), state: doc.status === DocStatus.SENT_BACK ? "now" : "done" }]
        : [{ label: t("บันทึกใบ"), state: "done" }];
  if (doc.status === DocStatus.CANCELLED) return <div className="slip-steps"><span className="slip-step slip-step--now"><i>✕</i>{t("ยกเลิกแล้ว")}</span></div>;
  return (
    <div className="slip-steps" aria-label={t("ขั้นตอน")}>
      {steps.map((s, i) => (
        <span key={s.label} style={{ display: "contents" }}>
          {i > 0 && <span className="slip-step-line" aria-hidden="true" />}
          <span className={`slip-step ${s.state === "done" ? "slip-step--done" : s.state === "now" ? "slip-step--now" : ""}`}>
            <i>{s.state === "done" ? "✓" : i + 1}</i>{s.label}
          </span>
        </span>
      ))}
    </div>
  );
}

function ReadOnlyLines({ lines }: { lines: DocLine[] }) {
  const costs = lines.some((l) => l.unit_cost_satang !== null);          // only sent to people who may see costs
  return (
    <div className="mh-tablewrap" style={{ border: 0 }}>
      <table className="mh-table">
        <thead><tr><th>{t("รายการ")}</th><th className="r">{t("ส่ง")}</th><th className="r">{t("รับ")}</th><th className="r">{t("คืน")}</th><th className="r">{t("หาย")}</th>{costs && <th className="r">{t("ราคาทุน/หน่วย")}</th>}</tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <td className="wrap">{l.name}{l.expires_on && <><br /><span className="xs ink-muted">{t("ขายได้ถึง {0}", showDate(l.expires_on))}</span></>}{l.refuse_reason && <><br /><span className="xs ink-muted">{REFUSE.find((r) => r.v === l.refuse_reason)?.l ?? l.refuse_reason}{l.refuse_note ? ` · ${l.refuse_note}` : ""}</span></>}</td>
              <td className="r">{Number(l.sent)} {unitText(l.unit)}</td>
              <td className="r">{l.received === null ? "—" : Number(l.received)}</td>
              <td className="r">{Number(l.refused) > 0 ? Number(l.refused) : "—"}</td>
              <td className="r">{Number(l.missing) > 0 ? Number(l.missing) : "—"}</td>
              {costs && <td className="r">{l.unit_cost_satang === null ? "—" : formatTHB(l.unit_cost_satang)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Counter for a quantity: the − and + buttons are large enough for a thumb. */
function Qty({ value, onChange, label, max }: { value: string; onChange: (v: string) => void; label: string; max: number }) {
  const n = Number(value) || 0;
  const step = (d: number) => onChange(String(Math.min(max, Math.max(0, n + d))));
  return (
    <span className="qty">
      <button type="button" aria-label={t("ลด {0}", label)} onClick={() => step(-1)}>−</button>
      <input aria-label={t("จำนวนที่รับ {0}", label)} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" aria-label={t("เพิ่ม {0}", label)} onClick={() => step(1)}>+</button>
    </span>
  );
}

/** Receiving a transfer. The form sits in the lines card; the confirm bar sits at the bottom of the page. */
function ReceiveSlip({ doc, toName, isSubstitute, onDone, aside }: { doc: FullDoc; toName: string; isSubstitute: boolean; onDone: () => void; aside: ReactNode }) {
  const [rows, setRows] = useState(() => doc.lines.map((l) => ({ line_id: l.id, received: String(Number(l.sent)), reason: "", note: "", sent: l.sent, name: l.name, unit: l.unit })));
  const [substitute, setSubstitute] = useState("");
  const shortTotal = rows.reduce((t, r) => t + Math.max(0, Number(r.sent) - Number(r.received)), 0);
  const [first] = useState(() => JSON.stringify(rows));
  useUnsaved(JSON.stringify(rows) !== first || substitute !== "");
  const confirm = useMutation({ meta: { done: t("รับของแล้ว") },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/documents/{number}/receive", {
      params: { path: { number: doc.number } },
      body: {
        lines: rows.map((r) => ({ line_id: r.line_id, received: r.received.trim(), reason: Number(r.received) < Number(r.sent) ? r.reason : "", note: r.note })),
        substitute_reason: isSubstitute ? substitute : "",
      },
    })),
    onSuccess: onDone,
  });
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <>
      <div className="slip-grid">
        <section className="panel" aria-labelledby="lines-h">
          <div className="panel-head"><h2 id="lines-h">{t("รายการ")}</h2><span className="small muted">{doc.lines.length} {t("รายการ##count")}</span></div>
          <form id="receive-form" onSubmit={(e) => { e.preventDefault(); confirm.mutate(); }} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p className="small" style={{ margin: 0 }}>{t("รับที่")} <b>{toName}</b></p>
            <p className="small muted" style={{ margin: 0 }}>{t("นับของที่มาถึงจริง ถ้าไม่ครบให้เลือกเหตุผล ของที่ชำรุดหรือไม่ตรงจะกลับคลังกลาง ของที่หายระหว่างทางจะไม่กลับ")}</p>
            {rows.map((r, i) => {
              const short = Number(r.received) < Number(r.sent);
              return (
                <div key={r.line_id} style={{ display: "grid", gap: 8, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                    <b style={{ flex: "1 1 200px" }}>{r.name}</b>
                    <span className="small muted">{t("ส่ง")} {Number(r.sent)} {unitText(r.unit)}</span>
                    <Qty value={r.received} onChange={(v) => set(i, { received: v })} label={r.name} max={Number(r.sent)} />
                  </div>
                  {short && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                      <div className="mh-chips" role="group" aria-label={t("เหตุผลที่ไม่ครบ {0}", r.name)}>
                        {REFUSE.map((o) => (
                          <button key={o.v} type="button" className="mh-chip" aria-pressed={r.reason === o.v} style={{ minHeight: 40 }} onClick={() => set(i, { reason: o.v })}>{o.l}</button>
                        ))}
                      </div>
                      {r.reason && r.reason !== "missing" && (
                        <input className="mh-input" aria-label={t("รายละเอียด {0}", r.name)} placeholder={r.reason === "other" ? t("ต้องพิมพ์รายละเอียด") : t("รายละเอียด (ถ้ามี)")} style={{ flex: "1 1 220px" }} value={r.note} onChange={(e) => set(i, { note: e.target.value })} />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {isSubstitute && (
              <div className="mh-field"><label className="mh-label" htmlFor="sub">{t("รับแทนผู้จัดการสาขา: เหตุผล")}</label>
                <input className="mh-input" id="sub" value={substitute} onChange={(e) => setSubstitute(e.target.value)} placeholder={t("เช่น ผู้จัดการสาขาไม่อยู่")} />
              </div>
            )}
            <ErrorNotice error={confirm.error} />
          </form>
        </section>
        {aside}
      </div>
      <div className="action-bar">
        <span className="grow">{shortTotal > 0 ? <><b style={{ color: "var(--ink)" }}>{t("ไม่ครบ")} {shortTotal} {t("ชิ้น")}</b> {t("· จะมีใบคืนสินค้าสำหรับส่วนที่ไม่รับ")}</> : <>{t("รับครบทุกรายการ")}</>}</span>
        <BusyButton busy={confirm.isPending} form="receive-form">{t("ยืนยันรับของ")}</BusyButton>
      </div>
    </>
  );
}

/** Receiving a store return at the central warehouse. Same layout as ReceiveSlip: form in the card, confirm bar at the page bottom. */
function ReceiveReturnSlip({ doc, needsReason, onDone, aside }: { doc: FullDoc; needsReason: boolean; onDone: () => void; aside: ReactNode }) {
  const [rows, setRows] = useState(() => doc.lines.map((l) => ({ line_id: l.id, restock: String(Number(l.sent)), discard: "0", sent: l.sent, name: l.name, unit: l.unit })));
  const [reason, setReason] = useState("");
  const [first] = useState(() => JSON.stringify(rows));
  useUnsaved(JSON.stringify(rows) !== first || reason !== "");
  const confirm = useMutation({ meta: { done: t("รับของแล้ว") },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/documents/{number}/receive-return", {
      params: { path: { number: doc.number } },
      body: { lines: rows.map((r) => ({ line_id: r.line_id, restock: r.restock.trim(), discard: r.discard.trim() })), substitute_reason: needsReason ? reason : "" },
    })),
    onSuccess: onDone,
  });
  return (
    <>
      <div className="slip-grid">
        <section className="panel" aria-labelledby="lines-h">
          <div className="panel-head"><h2 id="lines-h">{t("รายการ")}</h2><span className="small muted">{doc.lines.length} {t("รายการ##count")}</span></div>
          <form id="receive-form" onSubmit={(e) => { e.preventDefault(); confirm.mutate(); }} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p className="small muted" style={{ margin: 0 }}>{t("เข้าสต็อก = ยังขายได้ · ทิ้ง = เสียหายไม่กลับเข้าสต็อก · ส่วนที่นับไม่ครบจะถือว่าหาย")}</p>
            {rows.map((r, i) => (
              <div key={r.line_id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
                <b style={{ flex: "1 1 200px" }}>{r.name}</b>
                <span className="small muted">{t("ส่งคืน")} {Number(r.sent)} {unitText(r.unit)}</span>
                <label className="small">{t("เข้าสต็อก")} <input className="mh-input num" aria-label={t("เข้าสต็อก {0}", r.name)} style={{ width: 90 }} value={r.restock}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, restock: e.target.value } : x)))} /></label>
                <label className="small">{t("ทิ้ง")} <input className="mh-input num" aria-label={t("ทิ้ง {0}", r.name)} style={{ width: 90 }} value={r.discard}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, discard: e.target.value } : x)))} /></label>
              </div>
            ))}
            {needsReason && (
              <div className="mh-field"><label className="mh-label" htmlFor="rsub">{t("คุณเป็นผู้ส่งใบนี้เอง: เหตุผลที่รับแทน")}</label>
                <input className="mh-input" id="rsub" value={reason} onChange={(e) => setReason(e.target.value)} required />
              </div>
            )}
            <ErrorNotice error={confirm.error} />
          </form>
        </section>
        {aside}
      </div>
      <div className="action-bar">
        <span className="grow">{t("รับคืนเข้าคลังกลาง")}</span>
        <BusyButton busy={confirm.isPending} form="receive-form">{t("ยืนยันรับคืน")}</BusyButton>
      </div>
    </>
  );
}

function CancelSlip({ number, onDone }: { number: string; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const cancel = useMutation({ meta: { done: t("ยกเลิกใบส่งแล้ว") },
    mutationFn: async () => unwrap(await api.POST("/api/admin/inventory/documents/{number}/cancel", { params: { path: { number } }, body: { reason } })),
    onSuccess: onDone,
  });
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); cancel.mutate(); }}>
      <h2>{t("ยกเลิกใบส่ง")}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t("ของจะกลับเข้าคลังกลาง ทำได้เฉพาะก่อนสาขารับ")}</p>
      <div className="mh-field"><label className="mh-label" htmlFor="cr">{t("เหตุผล")}</label><input className="mh-input" id="cr" value={reason} onChange={(e) => setReason(e.target.value)} required /></div>
      <ErrorNotice error={cancel.error} />
      <button className="mh-btn mh-btn--secondary mh-btn--sm" type="submit" disabled={cancel.isPending || !reason.trim()} style={{ color: "var(--danger)" }}>{t("ยกเลิกใบส่ง")}</button>
    </form>
  );
}

/** Shown only when printing: a transfer slip with the number, place, vehicle, lines and signature boxes. */
export function PrintSlip({ doc }: { doc: FullDoc }) {
  const branches = useBranches();
  const nameOf = (code: string | null | undefined) => branches.data?.find((b) => b.code === code)?.name ?? code ?? "—";
  return (
    <div className="print-slip" aria-hidden="true">
      <style>{`
        .print-slip { display: none; }
        @media print {
          html, body { background: #fff !important; }
          body * { visibility: hidden; }
          .print-slip, .print-slip * { visibility: visible; }
          .print-slip { display: block; position: absolute; left: 0; top: 0; width: 100%; padding: 16mm; font-size: 12pt; color: #000; background: #fff; }
          .print-slip table { width: 100%; border-collapse: collapse; margin-top: 8mm; }
          .print-slip th, .print-slip td { border: 1px solid #000; padding: 4px 6px; text-align: left; }
          .print-slip .sign { display: flex; justify-content: space-between; margin-top: 18mm; }
          .print-slip .sign div { width: 40%; border-top: 1px solid #000; padding-top: 4px; text-align: center; }
        }
      `}</style>
      <h2 style={{ margin: 0 }}>ใบส่งสินค้า {doc.number}</h2>
      <p>จาก: {nameOf(doc.from_branch)} &nbsp;→&nbsp; ไป: <b>{nameOf(doc.to_branch)}</b></p>
      <p>รถที่ใช้ส่ง: {doc.vehicle} {doc.carrier && <>· ผู้นำส่ง: {doc.carrier}</>}</p>
      <p>วันที่ส่ง: {doc.sent_at ? formatThaiDate(doc.sent_at) : "—"}</p>
      <table>
        <thead><tr><th>#</th><th>รายการ</th><th>จำนวน</th></tr></thead>
        <tbody>{doc.lines.map((l, i) => <tr key={l.id}><td>{i + 1}</td><td>{l.name}</td><td>{String(Number(l.sent))} {l.unit}</td></tr>)}</tbody>
      </table>
      {doc.note && <p>หมายเหตุ: {doc.note}</p>}
      <div className="sign"><div>ผู้ส่ง</div><div>ผู้รับ (ตรวจนับแล้ว)</div></div>
    </div>
  );
}
