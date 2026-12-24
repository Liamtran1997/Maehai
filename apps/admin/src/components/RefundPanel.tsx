import { Perm, RefundMethod } from "@maehai/api-client";
import { formatTHB } from "@maehai/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { REFUND_METHODS } from "../lib/options";
import { Options } from "./Options";
import { BusyButton } from "./BusyButton";
import { api, bahtToSatang, satangToInput, unwrap, type Order } from "../lib/api";
import { useAuth } from "../lib/auth";
import { today } from "../lib/datetime";
import { ErrorNotice } from "./Notice";
import { showDate, t, label } from "../i18n";


/** Money owed after a paid order was cancelled: shows the debt, then the refund once somebody has written it down. */
export function RefundPanel({ order: o, onSaved }: { order: Order; onSaved: (o: Order) => void }) {
  const { can } = useAuth();
  const due = o.refund_due_satang;
  const [amount, setAmount] = useState(due ? satangToInput(due) : "");
  const [paidOn, setPaidOn] = useState(today());
  const [method, setMethod] = useState<RefundMethod>(RefundMethod.TRANSFER);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const satang = bahtToSatang(amount);
  const save = useMutation({
    mutationFn: async () => {
      if (!satang) throw new Error(t("กรอกเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง"));
      return unwrap(await api.POST("/api/admin/orders/{number}/refund", { params: { path: { number: o.number } }, body: { amount_satang: satang, paid_on: paidOn, method, reference, note } }));
    },
    onSuccess: onSaved,
  });

  if (o.refund) {
    const r = o.refund;
    return (
      <section className="apanel od-pay">
        <h2>{t("คืนเงินแล้ว")}</h2>
        <div className="rowline"><span className="ink-muted">{t("ยอดคืน")}</span><span className="num bold">{formatTHB(r.amount_satang)}</span></div>
        <div className="rowline"><span className="ink-muted">{t("วันที่คืน")}</span><span>{showDate(r.paid_on)}</span></div>
        {r.method && <div className="rowline"><span className="ink-muted">{t("คืนโดย")}</span><span>{label("RefundMethod", r.method)}{r.reference ? ` · ${r.reference}` : ""}</span></div>}
        {r.note && <p className="sm">{r.note}</p>}
        {r.recorded_by && <p className="xs ink-muted">{t("บันทึกโดย {0}", r.recorded_by)}</p>}
      </section>
    );
  }
  if (due == null) return null;
  if (!can(Perm.ORDERS_CANCEL_PAID)) return <div className="notice notice--warn od-pay"><p>{t("รอเจ้าของร้านหรือผู้จัดการคืนเงินลูกค้า")}</p></div>;
  return (
    <form className="apanel od-pay" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <h2>{t("บันทึกการคืนเงิน")}</h2>
      <div className="notice notice--warn"><p>{t("ลูกค้าชำระแล้ว {0} โอนคืนเองก่อน แล้วบันทึกที่นี่ ระบบไม่โอนเงินให้", formatTHB(due))}</p></div>
      <div className="mh-field"><label className="mh-label" htmlFor="ra">{t("ยอดคืน (บาท)")}</label><input className="mh-input num" id="ra" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
      <div className="mh-field"><label className="mh-label" htmlFor="rd">{t("วันที่คืน")}</label><input className="mh-input" id="rd" type="date" max={today()} required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></div>
      <div className="mh-field"><label className="mh-label" htmlFor="rm">{t("คืนโดย")}</label>
        <select className="mh-select" id="rm" value={method} onChange={(e) => setMethod(e.target.value as RefundMethod)}>
          <Options items={REFUND_METHODS} />
        </select></div>
      <div className="mh-field"><label className="mh-label" htmlFor="rf">{t("เลขที่รายการโอน (ถ้ามี)")}</label><input className="mh-input" id="rf" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} /></div>
      <div className="mh-field"><label className="mh-label" htmlFor="rn">{satang !== null && satang < due ? t("เหตุผลที่คืนไม่เต็มจำนวน") : t("หมายเหตุ (ถ้ามี)")}</label>
        <input className="mh-input" id="rn" maxLength={200} required={satang !== null && satang < due} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <ErrorNotice error={save.error} />
      <BusyButton busy={save.isPending}>{t("บันทึกว่าคืนเงินแล้ว")}</BusyButton>
    </form>
  );
}
