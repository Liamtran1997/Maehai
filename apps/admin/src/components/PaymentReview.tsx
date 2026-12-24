import { AccountStatus, OrderStatus, PaymentMethod, PaymentStatus, Perm } from "@maehai/api-client";
import { formatTHB } from "@maehai/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, bahtToSatang, satangToInput, unwrap, type Order, type Payment } from "../lib/api";
import { useAuth } from "../lib/auth";
import { toast } from "../lib/toast";
import { label, t } from "../i18n";
import { BusyButton } from "./BusyButton";
import { ErrorNotice } from "./Notice";
import { SlipImage } from "./SlipImage";

/** One attempt to pay: which account the money should be in, the slip, and what staff found in the bank. */
export function PaymentReview({ order: o, payment: p, onDone }: { order: Order; payment: Payment; onDone: () => void }) {
  const { can } = useAuth();
  const [amount, setAmount] = useState(satangToInput(p.amount_satang));
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);              // asked "did the money really arrive?"
  const received = bahtToSatang(amount);
  const waiting = o.status === OrderStatus.WAITING_PAYMENT;
  const online = p.method !== PaymentMethod.PROMPTPAY;      // the payment service decides, staff only look
  const open = !online && (p.status === PaymentStatus.SLIP_SUBMITTED || (waiting && (p.status === PaymentStatus.PENDING || p.status === PaymentStatus.SHORT)));
  const old = p.account && p.account.status !== AccountStatus.ACTIVE;
  const where = p.account ? `${p.account.bank || "PromptPay"} ··${p.account.last4}` : "PromptPay";

  const confirm = useMutation({
    meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/payments/{payment_id}/confirm", { params: { path: { payment_id: p.id } }, body: { received_satang: received, transaction_ref: reference.trim() } })),
    onSuccess: (r) => { toast(r.status === PaymentStatus.CONFIRMED ? t("ยืนยันการชำระเงินแล้ว") : t("บันทึกเงินที่ได้รับแล้ว")); setSure(false); onDone(); },
  });
  const reject = useMutation({
    meta: { done: t("ส่งกลับให้ลูกค้าแก้แล้ว") },
    mutationFn: async () => unwrap(await api.POST("/api/admin/payments/{payment_id}/reject", { params: { path: { payment_id: p.id } }, body: { reason: reason.trim() } })),
    onSuccess: () => { setReason(""); onDone(); },
  });

  const check = useMutation({
    meta: { done: false },
    mutationFn: async () => unwrap(await api.POST("/api/admin/payments/{payment_id}/check", { params: { path: { payment_id: p.id } } })),
    onSuccess: (r) => { toast(t("TrueMoney: {0}", label("PaymentStatus", r.status))); onDone(); },
  });

  // What confirming will do, said before it is done.
  const outcome = received === null ? "" : !waiting ? t("คำสั่งซื้อนี้ไม่ต้องใช้เงินแล้ว ระบบจะบันทึกว่าต้องคืน {0}", formatTHB(received))
    : received < p.amount_satang ? t("ยังขาด {0} คำสั่งซื้อจะรอให้ลูกค้าโอนส่วนที่ขาด", formatTHB(p.amount_satang - received))
    : received > p.amount_satang ? t("ลูกค้าโอนเกิน ระบบจะบันทึกว่าต้องคืน {0}", formatTHB(received - p.amount_satang)) : "";

  return (
    <div className="pay-review">
      <div className="rowline"><span className="ink-muted">{t("ยอด")}</span><span className="num bold">{formatTHB(p.amount_satang)}</span></div>
      {p.received_satang != null && p.received_satang !== p.amount_satang && <div className="rowline"><span className="ink-muted">{t("ได้รับจริง")}</span><span className="num bold">{formatTHB(p.received_satang)}</span></div>}
      <div className="rowline"><span className="ink-muted">{t("สถานะ")}</span><span className="bold">{label("PaymentStatus", p.status)}</span></div>
      <div className="rowline"><span className="ink-muted">{t("จ่ายด้วย")}</span><span className="bold">{label("PaymentMethod", p.method)}</span></div>
      {!online && <div className="rowline"><span className="ink-muted">{t("เงินต้องเข้าบัญชี")}</span><span className="bold">{where}</span></div>}
      {online && (
        <>
          {p.failure && <p className="sm">{label("GatewayFailure", p.failure)}</p>}
          {p.fee_satang != null && <div className="rowline"><span className="ink-muted">{t("ค่าธรรมเนียม")}</span><span className="num">{formatTHB(p.fee_satang)}</span></div>}
          {p.provider_ref && <p className="xs ink-muted" style={{ overflowWrap: "anywhere" }}>{t("เลขรายการ")} <span className="mh-code">{p.provider_ref}</span></p>}
          {waiting && p.status === PaymentStatus.PENDING && can(Perm.PAYMENTS_REVIEW) && (
            <><p className="sm ink-muted">{t("ลูกค้ากำลังจ่ายใน TrueMoney ระบบยืนยันให้เองเมื่อเงินเข้า")}</p><BusyButton busy={check.isPending} busyText={t("กำลังตรวจ…")} look="secondary" small type="button" onClick={() => check.mutate()}>{t("ถามผลจาก TrueMoney")}</BusyButton></>
          )}
        </>
      )}
      {old && open && <div className="notice notice--warn"><p><b>{t("ไม่ใช่บัญชีปัจจุบัน")}</b> {p.account!.status === AccountStatus.BLOCKED ? t("บัญชีนี้หยุดใช้ฉุกเฉิน เจ้าของร้านเท่านั้นที่ยืนยันได้") : t("ลูกค้าโอนด้วย QR เดิม ตรวจเงินเข้าที่ {0}", where)}</p></div>}
      {p.slip_used_by && <div className="notice notice--warn" role="alert"><p><b>{t("สลิปซ้ำ")}</b> {t("รูปนี้ใช้กับคำสั่งซื้อ {0} ไปแล้ว", p.slip_used_by)}</p></div>}
      {can(Perm.PAYMENTS_REVIEW) && (p.slip_url || p.earlier_slip_urls.length > 0) && (
        <div className="mh-row" style={{ gap: 8 }}>{p.slip_url && <SlipImage url={p.slip_url} />}{p.earlier_slip_urls.map((url) => <div key={url} className="slip-earlier"><SlipImage url={url} /><span className="xs ink-muted">{t("สลิปก่อนหน้า")}</span></div>)}</div>
      )}
      {p.reject_reason && <p className="sm ink-muted">{t("เหตุผลที่ไม่ผ่าน:")} {p.reject_reason}</p>}
      <ErrorNotice error={confirm.error ?? reject.error ?? check.error} />
      {can(Perm.PAYMENTS_REVIEW) && open && (
        <>
          <p className="xs ink-muted">{t("เปิดแอปธนาคาร {0} ดูว่าเงินเข้าจริง อย่าเชื่อรูปสลิปอย่างเดียว", where)}</p>
          <div className="form-grid">
            <div className="mh-field"><label className="mh-label" htmlFor={`got${p.id}`}>{p.status === PaymentStatus.SHORT || p.received_satang ? t("ยอดที่ได้รับรวมทั้งหมด (บาท)") : t("ยอดที่ได้รับจริง (บาท)")}</label>
              <input className="mh-input num" id={`got${p.id}`} inputMode="decimal" value={amount} aria-invalid={received === null} onChange={(e) => { setAmount(e.target.value); setSure(false); }} /></div>
            <div className="mh-field"><label className="mh-label" htmlFor={`ref${p.id}`}>{t("เลขอ้างอิงในสลิป (แนะนำ)")}</label>
              <input className="mh-input" id={`ref${p.id}`} maxLength={60} autoComplete="off" autoCapitalize="characters" value={reference} onChange={(e) => setReference(e.target.value)} />
              <span className="mh-help">{t("กันสลิปเดียวใช้สองออเดอร์")}</span></div>
          </div>
          {outcome && <p className="sm bold">{outcome}</p>}
          {sure ? (
            <div className="notice notice--warn" role="alert" style={{ flexDirection: "column" }}>
              <p>{!p.slip_url && <><b>{t("ลูกค้ายังไม่ส่งสลิป")}</b> </>}{t("ได้รับเงิน {0} เข้าบัญชี {1} แล้วใช่ไหม ยืนยันแล้วย้อนกลับไม่ได้", formatTHB(received ?? 0), where)}</p>
              <div className="mh-row"><BusyButton busy={confirm.isPending} small busyText={t("กำลังยืนยัน…")} onClick={() => confirm.mutate()} type="button">{t("ได้รับเงินแล้ว")}</BusyButton><button type="button" autoFocus className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setSure(false)}>{t("กลับ")}</button></div>
            </div>
          ) : <button type="button" className="mh-btn mh-btn--primary" disabled={!received} onClick={() => setSure(true)}>{t("ยืนยันการชำระเงิน")}</button>}
          {!sure && p.status === PaymentStatus.SLIP_SUBMITTED && (
            <div className="mh-field">
              <label className="mh-label" htmlFor={`rr${p.id}`}>{t("ไม่ผ่าน เพราะ")}</label>
              <input className="mh-input" id={`rr${p.id}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("เช่น ยอดไม่ตรง")} maxLength={200} />
              <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" disabled={!reason.trim() || reject.isPending} onClick={() => reject.mutate()}>{t("ส่งกลับให้ลูกค้าแก้")}</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
