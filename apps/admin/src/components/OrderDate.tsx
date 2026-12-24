import { Perm } from "@maehai/api-client";
import { formatDayRanges } from "@maehai/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { lang, showDate, t } from "../i18n";
import { api, unwrap, type Order } from "../lib/api";
import { useAuth } from "../lib/auth";
import { today } from "../lib/datetime";
import { KEY } from "../lib/queries";
import { STILL_HERE } from "../lib/status";
import { BusyButton } from "./BusyButton";
import { ErrorNotice } from "./Notice";

/** The day the goods are promised for, and a way to change it after talking to the customer. */
export function OrderDate({ order: o, onSaved }: { order: Order; onSaved: (fresh: Order) => void }) {
  const { can } = useAuth();
  const [date, setDate] = useState<string | null>(null);        // null = not changing
  const schedule = useQuery({ queryKey: [KEY.schedule], enabled: date !== null, queryFn: async () => unwrap(await api.GET("/api/shipping/schedule")) });
  const save = useMutation({ meta: { done: t("เปลี่ยนวันนัดรับแล้ว") },
    mutationFn: async (requested_date: string) => unwrap(await api.POST("/api/admin/orders/{number}/date", { params: { path: { number: o.number } }, body: { requested_date } })),
    onSuccess: (fresh) => { setDate(null); onSaved(fresh); },
  });
  const mayChange = can(Perm.ORDERS_FULFIL) && STILL_HERE.has(o.status);
  if (date === null) return (
    <span className="mh-row" style={{ gap: 8 }}>{showDate(o.requested_date)}
      {mayChange && <button type="button" className="linkish" aria-label={t("เปลี่ยนวันนัดรับ")} onClick={() => { save.reset(); setDate(o.requested_date); }}>{t("เปลี่ยน")}</button>}
    </span>
  );
  const closed = schedule.data?.closed_dates ?? [];
  const wrong = date && new Date(`${date}T00:00:00Z`).getUTCDay() === 0 ? t("ร้านหยุดวันอาทิตย์ เลือกวันอื่น") : closed.includes(date) ? t("ร้านหยุดวันนั้น เลือกวันอื่น") : "";
  return (
    <form className="order-date" onSubmit={(e) => { e.preventDefault(); if (!wrong) save.mutate(date); }}>
      <input className="mh-input" type="date" aria-label={t("วันนัดรับใหม่")} required min={today()} value={date} aria-invalid={!!wrong} aria-describedby="odh" onChange={(e) => setDate(e.target.value)} />
      <p className="mh-help" id="odh">
        {wrong ? <span role="alert" style={{ color: "var(--danger)" }}>{wrong}</span>
          : <>{o.line_linked ? t("ลูกค้าจะได้รับแจ้งทาง LINE") : t("ลูกค้าไม่ได้เชื่อม LINE โทรแจ้งก่อนเปลี่ยน")}{closed.length > 0 && <> · {t("ร้านหยุด {0}", formatDayRanges(closed, lang))}</>}</>}
      </p>
      <ErrorNotice error={save.error} />
      <div className="mh-row" style={{ gap: 8 }}>
        <BusyButton small busy={save.isPending} disabled={!!wrong || date === o.requested_date}>{t("บันทึกวันใหม่")}</BusyButton>
        <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setDate(null)}>{t("ไม่เปลี่ยนวัน")}</button>
      </div>
    </form>
  );
}
