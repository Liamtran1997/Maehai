import { AccountStatus, PaymentMethod, PromptPayIdType, type Schemas } from "@maehai/api-client";
import { formatTHB } from "@maehai/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { useState, type FormEvent } from "react";
import { BusyButton } from "../components/BusyButton";
import { Drawer } from "../components/Drawer";
import { EmptyState } from "../components/EmptyState";
import { ErrorNotice } from "../components/Notice";
import { Options } from "../components/Options";
import { api, unwrap } from "../lib/api";
import { showDateTime } from "../lib/datetime";
import { PROMPTPAY_ID_TYPES } from "../lib/options";
import { KEY, useRefresh } from "../lib/queries";
import { label, t } from "../i18n";

type Account = Schemas["AccountOut"];
const LOOK: Record<AccountStatus, [string, string]> = {
  draft: ["wait", "○"], active: ["done", "●"], retiring: ["paid", "◐"], blocked: ["cancel", "✕"], closed: ["wait", "✓"],
};
const nameOf = (a: Account) => `${a.bank || "PromptPay"} ··${a.promptpay_id.slice(-4)}`;

/** Which bank account customers pay into. Owner only. The rules are in docs/specs/payments.md, part 5. */
export function PaymentAccounts() {
  const list = useQuery({ queryKey: [KEY.paymentAccounts], queryFn: async () => unwrap(await api.GET("/api/admin/payment-accounts")) });
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const active = list.data?.find((a) => a.status === AccountStatus.ACTIVE);
  const open = list.data?.find((a) => a.id === openId);
  return (
    <>
      <div className="page-head">
        <div><h1>{t("การรับเงิน")}</h1><p>{t("บัญชีพร้อมเพย์ที่ลูกค้าโอนเข้า")}</p></div>
        <div className="actions"><button type="button" className="mh-btn mh-btn--primary mh-btn--sm" onClick={() => setAdding(true)}>{t("เพิ่มบัญชี")}</button></div>
      </div>
      <ErrorNotice error={list.error} />
      <Methods />
      <h2 style={{ font: "600 18px/1.6 var(--font-sans)", margin: 0 }}>{t("บัญชีพร้อมเพย์")}</h2>
      {list.data && !active && <div className="notice notice--warn" role="alert"><p><b>{t("ตอนนี้ลูกค้าจ่ายเงินไม่ได้")}</b> {t("ยังไม่มีบัญชีที่เปิดใช้")}</p></div>}
      <ul className="accounts">
        {list.data?.map((a) => (
          <li key={a.id} className={`apanel${a.status === AccountStatus.ACTIVE ? " accounts__on" : ""}`}>
            <div className="apanel-head">
              <h2>{nameOf(a)}</h2>
              <span className={`mh-status mh-status--${LOOK[a.status as AccountStatus][0]}`} data-glyph={LOOK[a.status as AccountStatus][1]}>{label("AccountStatus", a.status)}</span>
            </div>
            <p className="sm">{a.account_name || t("ยังไม่ได้ใส่ชื่อบัญชี")}<br /><span className="ink-muted">{label("PromptPayIdType", a.id_type)} <span className="num">{a.promptpay_id}</span></span></p>
            {a.status === AccountStatus.ACTIVE && a.activated_at && <p className="xs ink-muted">{t("ใช้ตั้งแต่ {0} โดย {1}", showDateTime(a.activated_at), a.activated_by)}</p>}
            {a.status === AccountStatus.RETIRING && a.close_from && (
              <div className="notice notice--warn"><p><b>{t("อย่าเพิ่งปิดบัญชีนี้ที่ธนาคาร")}</b> {t("ลูกค้าที่บันทึก QR เดิมไว้อาจยังโอนเข้ามา ปิดได้หลัง {0}", showDateTime(a.close_from))}</p></div>
            )}
            {a.slips_waiting > 0 && <p className="sm bold">{t("สลิปรอตรวจ {0} ใบ", a.slips_waiting)}</p>}
            {a.status !== AccountStatus.CLOSED && <div><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setOpenId(a.id)}>{t("จัดการ")}</button></div>}
          </li>
        ))}
      </ul>
      {list.data?.length === 0 && <EmptyState title={t("ยังไม่มีบัญชี")} hint={t("เพิ่มบัญชีพร้อมเพย์เพื่อเริ่มรับเงิน")} />}
      {adding && <AddAccount onClose={() => setAdding(false)} onAdded={(a) => { setAdding(false); setOpenId(a.id); }} />}
      {open && <ManageAccount key={`${open.id}-${open.status}`} account={open} replaces={active && active.id !== open.id ? active : undefined} onClose={() => setOpenId(null)} />}
    </>
  );
}

/** Which ways to pay customers are offered. */
function Methods() {
  const reload = useRefresh();
  const q = useQuery({ queryKey: [KEY.paymentMethods], queryFn: async () => unwrap(await api.GET("/api/admin/payment-methods")) });
  const set = useMutation({
    mutationFn: async (v: { method: PaymentMethod; enabled: boolean }) => unwrap(await api.PUT("/api/admin/payment-methods/{method}", { params: { path: { method: v.method } }, body: { enabled: v.enabled } })),
    onSuccess: () => reload(KEY.paymentMethods),
  });
  const on = q.data?.methods.some((m) => m.enabled && m.ready);
  return (
    <section className="apanel">
      <h2>{t("วิธีชำระเงินที่ลูกค้าเลือกได้")}</h2>
      <ErrorNotice error={q.error ?? set.error} />
      {q.data && !on && <div className="notice notice--warn" role="alert"><p><b>{t("ตอนนี้ลูกค้าจ่ายเงินไม่ได้")}</b> {t("เปิดอย่างน้อยหนึ่งวิธี")}</p></div>}
      <div>
        {q.data?.methods.map((m) => (
          <label key={m.method} className="method-row">
            <input type="checkbox" checked={m.enabled} disabled={set.isPending} onChange={(e) => set.mutate({ method: m.method as PaymentMethod, enabled: e.target.checked })} style={{ width: 22, height: 22, accentColor: "var(--leaf)", flex: "none" }} />
            <span><b>{label("PaymentMethod", m.method)}</b><br /><span className="sm ink-muted">{m.method === PaymentMethod.PROMPTPAY ? t("เข้าบัญชีร้านโดยตรง พนักงานตรวจสลิป") : t("ยืนยันอัตโนมัติ มีค่าธรรมเนียม")}{!m.ready && <> · <b>{m.method === PaymentMethod.PROMPTPAY ? t("ยังไม่มีบัญชีที่เปิดใช้") : t("ยังไม่ได้เชื่อมต่อผู้ให้บริการ ลูกค้าจึงยังไม่เห็น")}</b></>}</span></span>
          </label>
        ))}
      </div>
      {q.data?.statement_url && <a className="sm bold" href={q.data.statement_url} target="_blank" rel="noreferrer">{t("ดูรายการเงินเข้าของธนาคารจำลอง")}</a>}
    </section>
  );
}

function AddAccount({ onClose, onAdded }: { onClose: () => void; onAdded: (a: Account) => void }) {
  const reload = useRefresh();
  const [f, setF] = useState<{ id_type: PromptPayIdType; promptpay_id: string; bank: string; account_name: string }>({ id_type: PromptPayIdType.TAX_ID, promptpay_id: "", bank: "", account_name: "" });
  const add = useMutation({
    meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/payment-accounts", { body: f })),
    onSuccess: (a) => { reload(KEY.paymentAccounts); onAdded(a); },
  });
  return (
    <Drawer title={t("เพิ่มบัญชีรับเงิน")} onClose={onClose}>
      <form className="apanel" onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate(); }}>
        <p className="sm ink-muted">{t("แนะนำให้ใช้เลขผู้เสียภาษี ถ้าย้ายธนาคารภายหลัง QR จะไม่เปลี่ยน ส่วนเบอร์โทรที่เลิกใช้อาจไปผูกกับบัญชีคนอื่นได้")}</p>
        <div className="mh-field"><label className="mh-label" htmlFor="pat">{t("ผูกพร้อมเพย์ด้วย")}</label>
          <select className="mh-select" id="pat" value={f.id_type} onChange={(e) => setF({ ...f, id_type: e.target.value as PromptPayIdType })}><Options items={PROMPTPAY_ID_TYPES} /></select></div>
        <div className="mh-field"><label className="mh-label" htmlFor="pan">{t("เลขพร้อมเพย์")}</label><input className="mh-input num" id="pan" inputMode="numeric" autoComplete="off" maxLength={20} required value={f.promptpay_id} onChange={(e) => setF({ ...f, promptpay_id: e.target.value })} /></div>
        <div className="mh-field"><label className="mh-label" htmlFor="pab">{t("ธนาคาร")}</label><input className="mh-input" id="pab" maxLength={60} required placeholder="SCB" value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} /></div>
        <div className="mh-field"><label className="mh-label" htmlFor="pao">{t("ชื่อบัญชี (ตามที่แอปธนาคารแสดง)")}</label><input className="mh-input" id="pao" maxLength={120} required value={f.account_name} onChange={(e) => setF({ ...f, account_name: e.target.value })} />
          <span className="mh-help">{t("ลูกค้าเห็นชื่อนี้ใต้ QR เพื่อเทียบกับแอปธนาคารก่อนโอน")}</span></div>
        <ErrorNotice error={add.error} />
        <BusyButton busy={add.isPending}>{t("เพิ่มและไปทดสอบ")}</BusyButton>
        <p className="xs ink-muted">{t("ยังไม่เปลี่ยน QR ของลูกค้า จนกว่าจะทดสอบและเปิดใช้")}</p>
      </form>
    </Drawer>
  );
}

function ManageAccount({ account: a, replaces, onClose }: { account: Account; replaces?: Account; onClose: () => void }) {
  const reload = useRefresh();
  const done = () => reload(KEY.paymentAccounts, KEY.todo);
  const path = { params: { path: { account_id: a.id } } };
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [stopping, setStopping] = useState(false);
  const canStart = a.status === AccountStatus.DRAFT || a.status === AccountStatus.RETIRING;
  const canStop = a.status === AccountStatus.ACTIVE || a.status === AccountStatus.RETIRING;
  const qr = useQuery({ queryKey: [KEY.paymentAccounts, a.id, "qr"], enabled: canStart, staleTime: Infinity, queryFn: async () => unwrap(await api.GET("/api/admin/payment-accounts/{account_id}/test-qr", path)) });
  const [about, setAbout] = useState({ bank: a.bank, account_name: a.account_name });
  const describe = useMutation({ meta: { done: false }, mutationFn: async () => unwrap(await api.POST("/api/admin/payment-accounts/{account_id}/describe", { ...path, body: about })), onSuccess: done });
  const checked = useMutation({ meta: { done: false }, mutationFn: async () => unwrap(await api.POST("/api/admin/payment-accounts/{account_id}/name-checked", path)), onSuccess: done });
  const activate = useMutation({ meta: { done: t("เปลี่ยนบัญชีรับเงินแล้ว") }, mutationFn: async () => unwrap(await api.POST("/api/admin/payment-accounts/{account_id}/activate", { ...path, body: { password, reason } })), onSuccess: () => { done(); onClose(); } });
  const block = useMutation({ meta: { done: t("หยุดใช้บัญชีแล้ว") }, mutationFn: async () => unwrap(await api.POST("/api/admin/payment-accounts/{account_id}/block", { ...path, body: { reason } })), onSuccess: () => { done(); onClose(); } });
  const close = useMutation({ meta: { done: t("ปิดบัญชีแล้ว") }, mutationFn: async () => unwrap(await api.POST("/api/admin/payment-accounts/{account_id}/close", path)), onSuccess: () => { done(); onClose(); } });
  const remove = useMutation({ meta: { done: t("ลบแล้ว") }, mutationFn: async () => { const r = await api.DELETE("/api/admin/payment-accounts/{account_id}", path); if (r.error) unwrap(r); }, onSuccess: () => { done(); onClose(); } });
  return (
    <Drawer title={nameOf(a)} onClose={onClose}>
      {(!a.bank || !a.account_name) && (
        <form className="apanel" onSubmit={(e) => { e.preventDefault(); describe.mutate(); }}>
          <h2>{t("ใส่ชื่อบัญชี")}</h2>
          <div className="mh-field"><label className="mh-label" htmlFor="db">{t("ธนาคาร")}</label><input className="mh-input" id="db" maxLength={60} required placeholder="SCB" value={about.bank} onChange={(e) => setAbout({ ...about, bank: e.target.value })} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="dn">{t("ชื่อบัญชี (ตามที่แอปธนาคารแสดง)")}</label><input className="mh-input" id="dn" maxLength={120} required value={about.account_name} onChange={(e) => setAbout({ ...about, account_name: e.target.value })} /></div>
          <ErrorNotice error={describe.error} />
          <BusyButton busy={describe.isPending}>{t("บันทึก")}</BusyButton>
        </form>
      )}
      {canStart && (
        <>
          <section className="apanel">
            <h2>{t("1. ทดสอบ QR")} {a.name_checked_at && "✓"}</h2>
            <p className="sm">{t("สแกนด้วยแอปธนาคาร โอน {0} แล้วตรวจ 2 อย่าง: แอปแสดงชื่อ “{1}” และเงินเข้าบัญชี {2}", formatTHB(qr.data?.amount_satang ?? 100, { hideZeroSatang: true }), a.account_name || "?", a.bank || "?")}</p>
            {qr.data?.qr_payload.startsWith("http") && <a className="mh-btn mh-btn--secondary mh-btn--sm btn-link" href={qr.data.qr_payload} target="_blank" rel="noreferrer">{t("เปิดธนาคารจำลอง")}</a>}
            {qr.data && <div style={{ alignSelf: "center", padding: 12, background: "#fff" }}><QRCodeSVG value={qr.data.qr_payload} size={200} marginSize={2} role="img" aria-label={t("QR ทดสอบ")} /></div>}
            <ErrorNotice error={qr.error ?? checked.error} />
            {!a.name_checked_at && <BusyButton busy={checked.isPending} type="button" look="secondary" onClick={() => checked.mutate()}>{t("ชื่อถูกต้อง เงินเข้าแล้ว")}</BusyButton>}
          </section>
          <form className="apanel" onSubmit={(e) => { e.preventDefault(); activate.mutate(); }}>
            <h2>{t("2. เปิดใช้")}</h2>
            {replaces && <div className="notice notice--warn"><p>{t("ลูกค้าทุกคนจะเห็น QR ของบัญชีนี้แทน {0} ทันที สลิปที่ส่งมาแล้วยังอยู่กับบัญชีเดิม และต้องเฝ้าดูบัญชีเดิมต่อ", nameOf(replaces))}</p></div>}
            <div className="mh-field"><label className="mh-label" htmlFor="ar">{t("เหตุผล")}</label><input className="mh-input" id="ar" maxLength={200} required value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("เช่น เปลี่ยนธนาคาร")} /></div>
            <div className="mh-field"><label className="mh-label" htmlFor="ap">{t("รหัสผ่านของคุณ")}</label><input className="mh-input" id="ap" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <ErrorNotice error={activate.error} />
            <BusyButton busy={activate.isPending} disabled={!a.name_checked_at}>{t("เปิดใช้บัญชีนี้")}</BusyButton>
            {!a.name_checked_at && <p className="xs ink-muted">{t("ทดสอบ QR ก่อน จึงเปิดใช้ได้")}</p>}
          </form>
        </>
      )}
      {(a.status === AccountStatus.RETIRING || a.status === AccountStatus.BLOCKED) && (
        <section className="apanel">
          <h2>{t("เลิกใช้")}</h2>
          <ErrorNotice error={close.error} />
          <BusyButton busy={close.isPending} type="button" look="secondary" onClick={() => close.mutate()}>{t("ปิดบัญชีนี้ในระบบ")}</BusyButton>
        </section>
      )}
      {canStop && (
        <section className="apanel">
          <h2>{t("หยุดฉุกเฉิน")}</h2>
          <p className="sm ink-muted">{t("ใช้เมื่อบัญชีถูกอายัดหรือมีคนอื่นเข้าถึงได้ QR ของบัญชีนี้หยุดแสดงทันที")}{a.status === AccountStatus.ACTIVE ? ` ${t("และลูกค้าจะจ่ายไม่ได้จนกว่าจะเปิดบัญชีอื่น")}` : ""}</p>
          {stopping ? (
            <form className="apanel" style={{ padding: 0, border: 0 }} onSubmit={(e) => { e.preventDefault(); block.mutate(); }}>
              <div className="mh-field"><label className="mh-label" htmlFor="br">{t("เหตุผล")}</label><input className="mh-input" id="br" maxLength={200} required autoFocus value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              <ErrorNotice error={block.error} />
              <div className="mh-row"><button className="mh-btn mh-btn--danger mh-btn--sm" type="submit" disabled={block.isPending}>{t("หยุดใช้บัญชีนี้ทันที")}</button><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setStopping(false)}>{t("กลับ")}</button></div>
            </form>
          ) : <button type="button" className="mh-btn mh-btn--danger mh-btn--sm" style={{ alignSelf: "flex-start" }} onClick={() => setStopping(true)}>{t("หยุดฉุกเฉิน…")}</button>}
        </section>
      )}
      {a.status === AccountStatus.DRAFT && <section className="apanel"><ErrorNotice error={remove.error} /><BusyButton busy={remove.isPending} type="button" look="secondary" small onClick={() => remove.mutate()}>{t("ลบบัญชีนี้")}</BusyButton></section>}
    </Drawer>
  );
}
