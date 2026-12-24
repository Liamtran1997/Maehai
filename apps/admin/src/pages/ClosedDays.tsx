import type { Schemas } from "@maehai/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { BusyButton } from "../components/BusyButton";
import { EmptyState } from "../components/EmptyState";
import { ErrorNotice } from "../components/Notice";
import { locale, showDate, t } from "../i18n";
import { api, unwrap } from "../lib/api";
import { today } from "../lib/datetime";
import { KEY, useRefresh } from "../lib/queries";

type Day = Schemas["ClosedDayOut"];
const weekday = (d: string) => new Date(`${d}T00:00:00+07:00`).toLocaleDateString(locale, { weekday: "long", timeZone: "Asia/Bangkok" });
const blank = { first: "", last: "", note: "" };

/** Days without delivery or pickup, besides Sundays. Customers and staff cannot choose them (docs/specs/back-office.md, part 7). */
export function ClosedDays() {
  const reload = useRefresh();
  const days = useQuery({ queryKey: [KEY.closedDays], queryFn: async () => unwrap(await api.GET("/api/admin/closed-days")) });
  const [f, setF] = useState(blank);
  const [asking, setAsking] = useState<string | null>(null);
  const refresh = () => reload(KEY.closedDays, KEY.orderOptions, KEY.schedule);

  const close = useMutation({ meta: { done: t("บันทึกวันหยุดแล้ว") },
    mutationFn: async () => unwrap(await api.POST("/api/admin/closed-days", { body: { first: f.first, last: f.last || f.first, note: f.note } })),
    onSuccess: () => { setF(blank); refresh(); },
  });
  const open = useMutation({ meta: { done: t("เปิดรับวันนั้นแล้ว") },
    mutationFn: async (day: string) => unwrap(await api.DELETE("/api/admin/closed-days/{day}", { params: { path: { day } } })),
    onSuccess: () => { setAsking(null); refresh(); },
  });
  const promised = (d: Day) => d.orders.length > 0 && (
    <div className="notice notice--warn"><p>{t("มี {0} ออเดอร์นัดรับวันนี้ไว้แล้ว ติดต่อลูกค้าเพื่อเปลี่ยนวัน:", d.orders.length)}{" "}
      {d.orders.map((n, i) => <span key={n}>{i > 0 && ", "}<Link className="mh-code" to={`/orders/${n}`}>{n}</Link></span>)}</p></div>
  );

  return (
    <>
      <div className="page-head"><div><h1>{t("วันหยุดร้าน")}</h1><p>{t("วันที่ร้านไม่ส่งของและไม่ให้รับของ ลูกค้าเลือกวันเหล่านี้ไม่ได้ วันอาทิตย์หยุดอยู่แล้ว ไม่ต้องเพิ่ม")}</p></div></div>
      <ErrorNotice error={days.error ?? open.error} />
      <div className="cols cols--2-1" style={{ alignItems: "start" }}>
        <section className="apanel">
          <h2>{t("วันหยุดที่จะถึง")}</h2>
          {days.isLoading && <p className="ink-muted">{t("กำลังโหลด…")}</p>}
          {days.data?.length === 0 && <EmptyState title={t("ยังไม่มีวันหยุด")} hint={t("เพิ่มวันหยุดนักขัตฤกษ์และวันที่ร้านปิด ก่อนที่ลูกค้าจะจองวันนั้น")} />}
          {!!days.data?.length && (
            <ul className="closed-days">{days.data.map((d) => (
              <li key={d.day}>
                <div className="closed-days__row">
                  <div className="grow"><b>{showDate(d.day)}</b> <span className="ink-muted">{weekday(d.day)}</span>{d.note && <span className="closed-days__note">{d.note}</span>}</div>
                  {asking === d.day ? (
                    <div className="mh-row" style={{ gap: 8 }}>
                      <button type="button" className="mh-btn mh-btn--danger mh-btn--sm" disabled={open.isPending} onClick={() => open.mutate(d.day)}>{t("ยืนยันเปิดวันนี้")}</button>
                      <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setAsking(null)}>{t("ไม่เปลี่ยน")}</button>
                    </div>
                  ) : <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" aria-label={t("ลบวันหยุด {0}", showDate(d.day))} onClick={() => { open.reset(); setAsking(d.day); }}>{t("ลบ")}</button>}
                </div>
                {promised(d)}
              </li>
            ))}</ul>
          )}
        </section>
        <form className="apanel" onSubmit={(e: FormEvent) => { e.preventDefault(); close.mutate(); }}>
          <h2>{t("เพิ่มวันหยุด")}</h2>
          <div className="mh-field"><label className="mh-label" htmlFor="cf">{t("ตั้งแต่วันที่")}</label><input className="mh-input" id="cf" type="date" required min={today()} value={f.first} onChange={(e) => setF({ ...f, first: e.target.value })} /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="cl">{t("ถึงวันที่")}</label><input className="mh-input" id="cl" type="date" min={f.first || today()} value={f.last} onChange={(e) => setF({ ...f, last: e.target.value })} /><span className="mh-help">{t("เว้นว่างถ้าหยุดวันเดียว")}</span></div>
          <div className="mh-field"><label className="mh-label" htmlFor="cn">{t("หมายเหตุ (ถ้ามี)")}</label><input className="mh-input" id="cn" maxLength={100} placeholder={t("เช่น ปีใหม่")} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          <ErrorNotice error={close.error} />
          <BusyButton busy={close.isPending}>{t("บันทึก")}</BusyButton>
        </form>
      </div>
    </>
  );
}
