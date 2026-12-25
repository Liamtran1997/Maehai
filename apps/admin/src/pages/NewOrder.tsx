import { OrderChannel } from "@maehai/api-client";
import { Combobox, formatDayRanges, formatTHB, useAreas, type AreaSource } from "@maehai/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BusyButton } from "../components/BusyButton";
import { KEY, ORDER_KEYS, useRefresh } from "../lib/queries";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap } from "../lib/api";
import { useUnsaved } from "../lib/unsaved";
import { lang, t } from "../i18n";

const AREAS: AreaSource = {
  provinces: async () => unwrap(await api.GET("/api/shipping/areas")),
  districts: async (province_code) => unwrap(await api.GET("/api/shipping/areas/{province_code}", { params: { path: { province_code } } })),
};

type Line = { sku: string; quantity: string };

/** An order staff place for a customer who wrote on LINE or called. There is no price field: the server prices it like a
 * shop order. The customer then gets the link, agrees to the terms there and pays (docs/specs/day-close.md, part 5). */
export function NewOrder() {
  const nav = useNavigate();
  const reload = useRefresh();
  const options = useQuery({ queryKey: [KEY.orderOptions], queryFn: async () => unwrap(await api.GET("/api/admin/order-options")) });
  const [channel, setChannel] = useState<"line" | "phone">(OrderChannel.LINE);
  const [lines, setLines] = useState<Line[]>([{ sku: "", quantity: "1" }]);
  const [f, setF] = useState({ name: "", phone: "", method: "", date: "", note: "", coupon: "", address_line: "", subdistrict: "", district: "", province: "", postal_code: "" });
  const field = (key: keyof typeof f) => ({ value: f[key], onChange: (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value }) });
  const setLine = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const sizes = (options.data?.products ?? []).flatMap((p) => p.variants.map((v) => ({ ...v, name: `${p.name} (${v.label})` })));
  const method = options.data?.methods.find((m) => m.code === f.method) ?? options.data?.methods[0];
  const [typing, setTyping] = useState(false);            // the list does not have the place
  const areas = useAreas(f, (part) => setF((now) => ({ ...now, ...part })), AREAS, lang, !!method?.requires_address && !typing);
  const date = f.date || options.data?.earliest_date || "";
  const chosen = lines.filter((l) => l.sku);
  const goods = chosen.reduce((sum, l) => sum + (sizes.find((s) => s.sku === l.sku)?.price_satang ?? 0) * (Number(l.quantity) || 0), 0);

  const leave = useUnsaved(chosen.length > 0 || Object.entries(f).some(([k, v]) => k !== "method" && k !== "date" && v !== ""));
  const save = useMutation({ meta: { done: t("สร้างออเดอร์แล้ว") },
    mutationFn: async () => {
      const items = chosen.map((l) => ({ sku: l.sku, quantity: Number(l.quantity) }));
      if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1)) throw new Error(t("กรอกจำนวนเป็นตัวเลขเต็ม"));
      return unwrap(await api.POST("/api/admin/orders", {
        body: {
          channel, items, customer_name: f.name.trim(), phone: f.phone, shipping_method: method?.code ?? "", requested_date: date, note: f.note, coupon_code: f.coupon.trim(),
          address: method?.requires_address ? { address_line: f.address_line, subdistrict: f.subdistrict, district: f.district, province: f.province, postal_code: f.postal_code, unlisted: typing }
            : { address_line: "", subdistrict: "", district: "", province: "", postal_code: "", unlisted: false },
        },
      }));
    },
    onSuccess: (o) => { reload(...ORDER_KEYS); leave(() => nav(`/orders/${o.number}`)); },
  });

  return (
    <>
      <nav className="crumbs" aria-label={t("ตำแหน่ง##crumbs")}><Link to="/orders">{t("คำสั่งซื้อ")}</Link><span aria-hidden="true">›</span><span>{t("สร้างออเดอร์แทนลูกค้า")}</span></nav>
      <div className="page-head"><div><h1>{t("สร้างออเดอร์แทนลูกค้า")}</h1><p>{t("ราคา โปรโมชัน และสต็อกเหมือนสั่งในร้านออนไลน์ เสร็จแล้วคัดลอกลิงก์ส่งให้ลูกค้าชำระเงิน")}</p></div></div>
      <ErrorNotice error={options.error} />
      {options.data?.methods.length === 0 && <div className="notice notice--warn" role="alert"><p>{t("คุณยังไม่มีสาขาที่สร้างออเดอร์ได้ ให้เจ้าของร้านกำหนดสาขาให้ก่อน")}</p></div>}
      <form className="apanel" style={{ maxWidth: 820 }} onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
        <div className="mh-field"><span className="mh-label">{t("ลูกค้าสั่งทาง")}</span>
          <div className="seg" role="group" aria-label={t("ลูกค้าสั่งทาง")} style={{ alignSelf: "flex-start", justifySelf: "start" }}>
            <button type="button" aria-pressed={channel === OrderChannel.LINE} onClick={() => setChannel(OrderChannel.LINE)}>LINE</button>
            <button type="button" aria-pressed={channel === OrderChannel.PHONE} onClick={() => setChannel(OrderChannel.PHONE)}>{t("โทรศัพท์")}</button>
          </div></div>
        <div className="mh-field"><span className="mh-label">{t("รายการสินค้า")}</span>
          <div style={{ display: "grid", gap: 8 }}>
            {lines.map((l, i) => (
              <div key={i} className="mh-row" style={{ gap: 8 }}>
                <select className="mh-select" aria-label={t("รายการที่ {0}", i + 1)} style={{ flex: "1 1 240px", minWidth: 0 }} value={l.sku} onChange={(e) => setLine(i, { sku: e.target.value })} required={i === 0}>
                  <option value="">{t("— เลือกรายการ —")}</option>
                  {sizes.map((s) => <option key={s.sku} value={s.sku} disabled={s.available === 0}>{s.name} · {formatTHB(s.price_satang, { hideZeroSatang: true })}{s.available === 0 ? ` · ${t("หมด")}` : s.available != null ? ` · ${t("เหลือ {0}", s.available)}` : ""}</option>)}
                </select>
                <input className="mh-input num" aria-label={t("จำนวนที่ {0}", i + 1)} inputMode="numeric" style={{ width: 90 }} value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
                {lines.length > 1 && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setLines(lines.filter((_, j) => j !== i))}>{t("ลบ")}</button>}
              </div>
            ))}
            <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" style={{ justifySelf: "start" }} onClick={() => setLines([...lines, { sku: "", quantity: "1" }])}>{t("+ เพิ่มรายการ")}</button>
          </div></div>
        <div className="form-grid">
          <div className="mh-field"><label className="mh-label" htmlFor="on">{t("ชื่อลูกค้า")}</label><input className="mh-input" id="on" maxLength={120} required {...field("name")} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="op">{t("เบอร์โทร")}</label><input className="mh-input num" id="op" inputMode="tel" required {...field("phone")} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="om">{t("วิธีรับ")}</label>
            <select className="mh-select" id="om" value={method?.code ?? ""} onChange={(e) => setF({ ...f, method: e.target.value })}>
              {options.data?.methods.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
            </select></div>
          <div className="mh-field"><label className="mh-label" htmlFor="od">{t("นัดรับ")}</label><input className="mh-input" id="od" type="date" min={options.data?.earliest_date} required value={date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            {options.data?.closed_dates.includes(date) ? <span className="mh-help" role="alert" style={{ color: "var(--danger)" }}>{t("ร้านหยุดวันนั้น เลือกวันอื่น")}</span>
              : !!options.data?.closed_dates.length && <span className="mh-help">{t("ร้านหยุด {0}", formatDayRanges(options.data.closed_dates, lang))}</span>}</div>
          {method?.requires_address && (
            <>
              <div className="mh-field"><label className="mh-label" htmlFor="oa">{t("บ้านเลขที่ ซอย ถนน")}</label><input className="mh-input" id="oa" required {...field("address_line")} /></div>
              <div className="mh-field"><label className="mh-label" htmlFor="ov">{t("จังหวัด")}</label>{typing ? <input className="mh-input" id="ov" required maxLength={80} {...field("province")} /> : <Combobox id="ov" required options={areas.provinces} value={f.province} onChange={areas.pickProvince} placeholder={t("พิมพ์หรือเลือก")} none={t("ไม่พบชื่อนี้")} />}</div>
              <div className="mh-field"><label className="mh-label" htmlFor="oi">{t("อำเภอ/เขต")}</label>{typing ? <input className="mh-input" id="oi" required maxLength={80} {...field("district")} /> : <Combobox id="oi" required options={areas.districts} value={f.district} onChange={areas.pickDistrict} disabled={!f.province} placeholder={t("พิมพ์หรือเลือก")} none={t("ไม่พบชื่อนี้")} />}</div>
              <div className="mh-field"><label className="mh-label" htmlFor="os">{t("ตำบล/แขวง")}</label>{typing ? <input className="mh-input" id="os" required maxLength={80} {...field("subdistrict")} /> : <Combobox id="os" required options={areas.subdistricts} value={f.subdistrict} onChange={areas.pickSubdistrict} disabled={!f.district} placeholder={t("พิมพ์หรือเลือก")} none={t("ไม่พบชื่อนี้")} />}</div>
              <div className="mh-field"><label className="mh-label" htmlFor="oz">{t("รหัสไปรษณีย์")}</label>{!typing && areas.postalCodes.length > 1 ? (
                <select className="mh-select" id="oz" required {...field("postal_code")}><option value="">{t("เลือกตามพื้นที่")}</option>{areas.postalCodes.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.where}</option>)}</select>
              ) : <input className="mh-input num" id="oz" inputMode="numeric" maxLength={5} required {...field("postal_code")} />}</div>
              <div className="mh-field" style={{ alignSelf: "end" }}><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" aria-pressed={typing} onClick={() => setTyping(!typing)}>{typing ? t("เลือกจากรายการ") : t("ไม่พบที่อยู่ พิมพ์เอง")}</button></div>
              {areas.failed && !typing && <div className="notice notice--warn" role="alert"><p>{t("โหลดรายชื่อจังหวัดไม่สำเร็จ")} <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={areas.retry}>{t("ลองใหม่")}</button></p></div>}
            </>
          )}
          <div className="mh-field"><label className="mh-label" htmlFor="oc">{t("โค้ดส่วนลด (ถ้ามี)")}</label><input className="mh-input" id="oc" maxLength={24} {...field("coupon")} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="ot">{t("หมายเหตุ (ถ้ามี)")}</label><input className="mh-input" id="ot" maxLength={300} {...field("note")} /></div>
        </div>
        <div className="rowline"><span className="ink-muted">{t("ยอดสินค้า (ก่อนโค้ดและค่าจัดส่ง)")}</span><span className="mh-price num">{formatTHB(goods)}</span></div>
        <ErrorNotice error={save.error} />
        <BusyButton busy={save.isPending} disabled={!method || chosen.length === 0}>{t("สร้างออเดอร์")}</BusyButton>
      </form>
    </>
  );
}
