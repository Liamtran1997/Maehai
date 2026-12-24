import { StatusPill, formatTHB } from "@maehai/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ErrorNotice } from "../components/Notice";
import { RefundPanel } from "../components/RefundPanel";
import { api, bahtToSatang, unwrap, type Order } from "../lib/api";
import { useAuth } from "../lib/auth";
import { CAN_CANCEL, NEXT_STATUS, PILL, PILL_LABEL } from "../lib/status";
import { showDate, locale, t } from "../i18n";

export function OrderDetail() {
  const { number = "" } = useParams();
  const qc = useQueryClient();
  const { can } = useAuth();
  const key = ["order", number];
  const q = useQuery({ queryKey: key, refetchInterval: 15_000, queryFn: async () => unwrap(await api.GET("/api/admin/orders/{number}", { params: { path: { number } } })) });

  const done = (o?: unknown) => { void qc.invalidateQueries({ queryKey: key }); void qc.invalidateQueries({ queryKey: ["orders"] }); void qc.invalidateQueries({ queryKey: ["todo"] }); void o; };
  const [feeText, setFeeText] = useState("");
  const [tracking, setTracking] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [copied, setCopied] = useState(false);
  const branches = useQuery({ queryKey: ["branches"], enabled: can("inventory.view"), queryFn: async () => unwrap(await api.GET("/api/admin/inventory/branches")) });
  const moveBranch = useMutation({
    mutationFn: async (branch: string) => unwrap(await api.POST("/api/admin/orders/{number}/branch", { params: { path: { number } }, body: { branch } })),
    onSuccess: (o) => { qc.setQueryData(key, o); done(); },
  });

  const fee = useMutation({
    mutationFn: async (satang: number) => unwrap(await api.POST("/api/admin/orders/{number}/fee", { params: { path: { number } }, body: { fee_satang: satang } })),
    onSuccess: (o) => { setFeeText(""); qc.setQueryData(key, o); done(); },
  });
  const status = useMutation({
    mutationFn: async (v: { to: string; tracking?: string }) => unwrap(await api.POST("/api/admin/orders/{number}/status", { params: { path: { number } }, body: { status: v.to, tracking_ref: v.tracking ?? "" } })),
    onSuccess: (o) => { setConfirmCancel(false); qc.setQueryData(key, o); done(); },
  });
  const confirmPay = useMutation({
    mutationFn: async (id: number) => unwrap(await api.POST("/api/admin/payments/{payment_id}/confirm", { params: { path: { payment_id: id } } })),
    onSuccess: () => done(),
  });
  const rejectPay = useMutation({
    mutationFn: async (id: number) => unwrap(await api.POST("/api/admin/payments/{payment_id}/reject", { params: { path: { payment_id: id } }, body: { reason: rejectReason.trim() } })),
    onSuccess: () => { setRejectReason(""); done(); },
  });

  if (q.isLoading) return <p className="ink-muted">{t("กำลังโหลด…")}</p>;
  if (q.error || !q.data) return <><Link to="/orders">{t("← กลับ")}</Link><ErrorNotice error={q.error ?? new Error(t("ไม่พบคำสั่งซื้อ"))} /></>;
  const o: Order = q.data;
  const p = o.payment;
  // Picking up in a shop has no delivery fee to quote, so the form is only for the other ways of receiving.
  const quoteOpen = can("orders.quote") && o.shipping_method.kind !== "pickup" && (o.status === "pending_quote" || o.status === "waiting_payment");
  const mayCancel = CAN_CANCEL.has(o.status) && can(o.status === "paid" || o.status === "packing" ? "orders.cancel_paid" : "orders.cancel");
  const feeSatang = bahtToSatang(feeText);
  const mutationError = fee.error ?? status.error ?? confirmPay.error ?? rejectPay.error ?? moveBranch.error;
  const canMoveBranch = can("orders.fulfil") && can("inventory.view") && !["pickup"].includes(o.shipping_method.kind) && ["pending_quote", "waiting_payment", "paid", "packing"].includes(o.status);

  return (
    <>
      <div className="topbar">
        <Link className="icon-btn" to="/orders" aria-label={t("กลับไปรายการคำสั่งซื้อ")}><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></Link>
        <h1 style={{ marginRight: 0 }}><span className="mh-code" style={{ fontSize: 22 }}>{o.number}</span></h1>
        <span style={{ marginRight: "auto" }}><StatusPill status={PILL[o.status]} label={PILL_LABEL[PILL[o.status]]} /></span>
        <span className="sm ink-muted">{o.status_label}</span>
      </div>
      <ErrorNotice error={mutationError} />

      <div className="cols cols--2-1 cols--order">
        <div className="col-stack">
          <section className="apanel od-items">
            <h2>{t("รายการสินค้า")}</h2>
            <div className="mh-tablewrap" style={{ border: 0 }}>
              <table className="mh-table">
                <thead><tr><th>{t("สินค้า")}</th><th className="r">{t("ราคา")}</th><th className="r">{t("จำนวน")}</th><th className="r">{t("รวม")}</th></tr></thead>
                <tbody>{o.items.map((i) => <tr key={i.sku}><td>{i.product_name} ({i.variant_label}){i.promotion_name && <><br /><span className="xs" style={{ color: "var(--band-red)" }}>{i.promotion_name}</span></>}</td><td className="r">{formatTHB(i.unit_price_satang)}{i.list_price_satang && i.list_price_satang > i.unit_price_satang ? <><br /><s className="xs ink-muted">{formatTHB(i.list_price_satang)}</s></> : null}</td><td className="r">{i.quantity}</td><td className="r">{formatTHB(i.line_total_satang)}</td></tr>)}</tbody>
              </table>
            </div>
            <hr className="hr" />
            <div className="rowline"><span className="ink-muted">{t("ยอดสินค้า")}</span><span className="num">{formatTHB(o.subtotal_satang)}</span></div>
            {o.coupon_discount_satang > 0 && <div className="rowline"><span className="ink-muted">{t("โค้ด")} <span className="mh-code">{o.coupon_code}</span></span><span className="num">−{formatTHB(o.coupon_discount_satang)}</span></div>}
            {o.discount_satang > 0 && <div className="rowline"><span className="ink-muted">{t("ส่วนลดโปรโมชัน (รวมในยอดแล้ว)")}</span><span className="num">−{formatTHB(o.discount_satang)}</span></div>}
            <div className="rowline"><span className="ink-muted">{t("ค่าจัดส่ง")}</span><span className="num">{o.shipping_waived ? t("ส่งฟรี") : o.shipping_fee_satang === null ? t("ยังไม่แจ้ง") : formatTHB(o.shipping_fee_satang)}</span></div>
            {o.vat_satang > 0 && <div className="rowline"><span className="ink-muted">{t("ภาษีมูลค่าเพิ่มรวมในยอด")}</span><span className="num">{formatTHB(o.vat_satang)}</span></div>}
            <div className="rowline"><span className="bold">{t("รวมทั้งสิ้น")}</span><span className="mh-price num">{o.total_satang === null ? "—" : formatTHB(o.total_satang)}</span></div>
          </section>

          {quoteOpen && (
            <section className="apanel od-fee">
              <h2>{t("ค่าจัดส่ง")}</h2>
              {o.status === "waiting_payment" && o.shipping_fee_satang !== null && <div className="notice notice--ok"><p>{t("แจ้งค่าจัดส่งแล้ว ลูกค้าเห็น QR ชำระเงินในหน้าคำสั่งซื้อ แก้ได้จนกว่าลูกค้าจะแนบสลิป แก้แล้ว QR เดิมจะใช้ไม่ได้")}</p></div>}
              <form className="form-grid" onSubmit={(e) => { e.preventDefault(); if (feeSatang !== null) fee.mutate(feeSatang); }}>
                <div className="mh-field"><label className="mh-label" htmlFor="fee">{t("ค่าจัดส่ง (บาท)")}</label>
                  <input className="mh-input num" id="fee" inputMode="decimal" value={feeText} onChange={(e) => setFeeText(e.target.value)} placeholder={o.shipping_fee_satang === null ? t("เช่น 120") : String(o.shipping_fee_satang / 100)} aria-invalid={feeText !== "" && feeSatang === null} />
                  <span className="mh-help">{feeText !== "" && feeSatang === null ? t("กรอกเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง") : t("ขนส่ง: {0}", o.shipping_method.name)}</span></div>
                <div style={{ alignSelf: "end" }}><button className="mh-btn mh-btn--primary" type="submit" disabled={feeSatang === null || fee.isPending}>{fee.isPending ? t("กำลังบันทึก…") : t("บันทึกค่าจัดส่ง")}</button></div>
              </form>
            </section>
          )}

          <section className="apanel od-history">
            <h2>{t("ประวัติ")}</h2>
            <ol className="tl">
              {o.events.map((e, i) => (
                <li key={i} className={i === o.events.length - 1 ? "now" : "done"}>
                  <span className="pt">{i === o.events.length - 1 ? "" : "✓"}</span>
                  <div><h3>{e.kind === "created" ? (o.created_by ? t("{0} สร้างออเดอร์แทนลูกค้า", o.created_by) : t("ลูกค้าสั่งซื้อ")) : e.kind === "slip_submitted" ? t("ลูกค้าแนบสลิป {0}", e.detail) : e.detail || e.kind}</h3><p className="xs ink-muted">{new Date(e.created_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" })}</p></div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="col-stack">
          {o.customer_url && can("orders.create") && (o.status === "pending_quote" || o.status === "waiting_payment") && (
            <section className="apanel od-fee">
              <h2>{t("ลิงก์สำหรับลูกค้า")}</h2>
              <p className="sm ink-muted">{o.needs_terms ? t("ส่งลิงก์นี้ให้ลูกค้า ลูกค้าต้องกดยอมรับเงื่อนไขก่อนจึงจะเห็น QR ชำระเงิน") : t("ลูกค้าดูสถานะและชำระเงินได้จากลิงก์นี้")}</p>
              <input className="mh-input" aria-label={t("ลิงก์สำหรับลูกค้า")} readOnly value={o.customer_url} onFocus={(e) => e.target.select()} />
              <button className="mh-btn mh-btn--secondary mh-btn--sm" type="button" onClick={() => { void navigator.clipboard?.writeText(o.customer_url ?? "").then(() => setCopied(true)); }}>{copied ? t("คัดลอกแล้ว") : t("คัดลอกลิงก์")}</button>
            </section>
          )}
          <RefundPanel key={`${o.number}-${o.refund_due_satang}`} order={o} onSaved={(fresh) => { qc.setQueryData(key, fresh); done(); void qc.invalidateQueries({ queryKey: ["summary"] }); }} />
          <section className="apanel od-pay">
            <h2>{t("การชำระเงิน")}</h2>
            {!p && <p className="ink-muted">{t("ยังไม่มีการชำระเงิน")}</p>}
            {p && !can("payments.review") && <p className="xs ink-muted">{t("ตำแหน่งของคุณไม่เห็นสลิปและไม่ยืนยันการชำระเงิน")}</p>}
            {p && (
              <>
                <div className="rowline"><span className="ink-muted">{t("ยอด")}</span><span className="num bold">{formatTHB(p.amount_satang)}</span></div>
                <div className="rowline"><span className="ink-muted">{t("สถานะ")}</span><span className="bold">{{ pending: t("รอชำระ"), slip_submitted: t("รอตรวจสลิป"), confirmed: t("ยืนยันแล้ว"), rejected: t("ไม่ผ่าน"), expired: t("QR หมดอายุ") }[p.status] ?? p.status}</span></div>
                {p.slip_url && <a href={p.slip_url} target="_blank" rel="noreferrer"><img src={p.slip_url} alt={t("สลิปการโอน")} style={{ width: "100%", maxHeight: 360, objectFit: "contain", borderRadius: 12, background: "var(--surface-300)" }} /></a>}
                {p.reject_reason && <p className="sm ink-muted">{t("เหตุผลที่ไม่ผ่าน:")} {p.reject_reason}</p>}
                {can("payments.review") && (p.status === "slip_submitted" || p.status === "pending") && o.status === "waiting_payment" && (
                  <>
                    <p className="xs ink-muted">{t("เทียบยอดและบัญชีผู้รับในสลิป กับ")} {formatTHB(p.amount_satang)} {t("ก่อนกดยืนยัน")}</p>
                    <button className="mh-btn mh-btn--primary" disabled={confirmPay.isPending} onClick={() => confirmPay.mutate(p.id)}>{confirmPay.isPending ? t("กำลังยืนยัน…") : t("ยืนยันการชำระเงิน")}</button>
                    {p.status === "slip_submitted" && (
                      <div className="mh-field">
                        <label className="mh-label" htmlFor="rr">{t("ไม่ผ่าน เพราะ")}</label>
                        <input className="mh-input" id="rr" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder={t("เช่น ยอดไม่ตรง")} maxLength={200} />
                        <button className="mh-btn mh-btn--secondary mh-btn--sm" disabled={!rejectReason.trim() || rejectPay.isPending} onClick={() => rejectPay.mutate(p.id)}>{t("ส่งกลับให้ลูกค้าแก้")}</button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </section>

          <section className="apanel od-actions">
            <h2>{t("ดำเนินการ")}</h2>
            {(can("orders.fulfil") ? NEXT_STATUS[o.status] ?? [] : []).map((n) => (
              <div key={n.to} className="mh-field">
                {n.askTracking && (<><label className="mh-label" htmlFor="trk">{t("เลขใบฝากส่ง / เลขพัสดุ (ถ้ามี)")}</label><input className="mh-input" id="trk" value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={60} /></>)}
                <button className="mh-btn mh-btn--primary" disabled={status.isPending} onClick={() => status.mutate({ to: n.to, tracking: n.askTracking ? tracking : undefined })}>{n.label}</button>
              </div>
            ))}
            {!(can("orders.fulfil") && NEXT_STATUS[o.status]?.length) && !mayCancel && <p className="ink-muted">{CAN_CANCEL.has(o.status) || NEXT_STATUS[o.status]?.length ? t("ไม่มีการดำเนินการที่ตำแหน่งของคุณทำได้ในขั้นตอนนี้") : t("คำสั่งซื้อนี้ปิดแล้ว")}</p>}
            {o.tracking_ref && <p className="sm">{t("เลขพัสดุ:")} <span className="mh-code">{o.tracking_ref}</span></p>}
            {mayCancel && (confirmCancel ? (
              <div className="notice notice--warn" role="alert" style={{ flexDirection: "column" }}>
                <p>{o.status === "paid" || o.status === "packing" ? t("ลูกค้าชำระเงินแล้ว ระบบไม่คืนเงินให้ ต้องโอนคืนเองนอกระบบ แล้วบันทึกการคืนเงินในหน้านี้ ") : ""}{t("ยืนยันยกเลิก")} {o.number}{t("? ย้อนกลับไม่ได้")}</p>
                <div className="mh-row"><button className="mh-btn mh-btn--danger mh-btn--sm" disabled={status.isPending} onClick={() => status.mutate({ to: "cancelled" })}>{t("ยืนยันยกเลิก")}</button><button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setConfirmCancel(false)}>{t("ไม่ยกเลิก")}</button></div>
              </div>
            ) : <button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setConfirmCancel(true)}>{t("ยกเลิกคำสั่งซื้อ")}</button>)}
          </section>

          <section className="apanel od-customer">
            <h2>{t("ลูกค้าและการจัดส่ง")}</h2>
            <dl className="kv">
              {o.channel !== "online" && <><dt>{t("ช่องทาง")}</dt><dd>{o.channel_label} · {o.created_by}</dd></>}
              <dt>{t("ชื่อ")}</dt><dd>{o.customer_name}</dd>
              <dt>{t("โทร")}</dt><dd className="num">{o.phone}</dd>
              <dt>LINE</dt><dd>{o.line_linked ? t("เชื่อมต่อแล้ว ได้รับแจ้งเตือนอัตโนมัติ") : t("ยังไม่เชื่อมต่อ ต้องแจ้งทางโทรศัพท์")}</dd>
              <dt>{t("วิธีรับ")}</dt><dd>{o.shipping_method.name}</dd>
              <dt>{t("จัดจากสาขา")}</dt><dd>{canMoveBranch ? (
                <select className="mh-select" style={{ minHeight: 36 }} aria-label={t("สาขาที่จัดสินค้า")} value={o.fulfillment_branch?.code ?? ""} disabled={moveBranch.isPending} onChange={(e) => moveBranch.mutate(e.target.value)}>
                  {!o.fulfillment_branch && <option value="">—</option>}
                  {branches.data?.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                </select>) : (o.fulfillment_branch?.name ?? "—")}</dd>
              <dt>{t("นัดรับ")}</dt><dd>{showDate(o.requested_date)}</dd>
              {o.address_line && <><dt>{t("ที่อยู่")}</dt><dd>{[o.address_line, o.subdistrict, o.district, o.province, o.postal_code].filter(Boolean).join(" ")}</dd></>}
              {o.note && <><dt>{t("หมายเหตุ")}</dt><dd>{o.note}</dd></>}
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}
