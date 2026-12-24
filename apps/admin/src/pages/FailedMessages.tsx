import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { ErrorNotice } from "../components/Notice";
import { t } from "../i18n";
import { api, unwrap } from "../lib/api";
import { showDateTime } from "../lib/datetime";
import { KEY, useRefresh } from "../lib/queries";

/** LINE messages nobody received. Tell the person another way and put it away, or send it again. */
export function FailedMessages() {
  const reload = useRefresh();
  const q = useQuery({ queryKey: [KEY.failedMessages], queryFn: async () => unwrap(await api.GET("/api/admin/failed-messages")) });
  const refresh = () => reload(KEY.failedMessages, KEY.todo);
  const retry = useMutation({ meta: { done: t("เข้าคิวส่งอีกครั้งแล้ว") }, onSuccess: refresh,
    mutationFn: async (message_id: number) => unwrap(await api.POST("/api/admin/failed-messages/{message_id}/retry", { params: { path: { message_id } } })) });
  const dismiss = useMutation({ meta: { done: t("เก็บออกจากรายการแล้ว") }, onSuccess: refresh,
    mutationFn: async (message_id: number) => unwrap(await api.POST("/api/admin/failed-messages/{message_id}/dismiss", { params: { path: { message_id } } })) });
  const busy = retry.isPending || dismiss.isPending;
  return (
    <>
      <div className="page-head"><div><h1>{t("ข้อความ LINE ที่ส่งไม่สำเร็จ")}</h1><p>{t("ติดต่อลูกค้าทางอื่นแล้วกด “จัดการแล้ว” หรือส่งอีกครั้ง")}</p></div></div>
      <ErrorNotice error={q.error ?? retry.error ?? dismiss.error} />
      {q.isLoading && <p className="ink-muted">{t("กำลังโหลด…")}</p>}
      {q.data?.length === 0 && <section className="apanel"><EmptyState title={t("ส่งครบทุกข้อความ")} /></section>}
      {q.data?.map((m) => (
        <section key={m.id} className="apanel">
          <p className="sm ink-muted">{showDateTime(m.created_at)} · {m.audience === "customer" ? t("ถึงลูกค้า") : t("ถึงพนักงาน")}{m.order && <> · <Link className="mh-code" to={`/orders/${m.order}`}>{m.order}</Link></>}</p>
          <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{m.text}</p>
          <p className="xs ink-muted" style={{ overflowWrap: "anywhere" }}>{t("สาเหตุจาก LINE: {0}", m.error)}</p>
          <div className="mh-row" style={{ gap: 8 }}>
            <button type="button" className="mh-btn mh-btn--primary mh-btn--sm" disabled={busy} onClick={() => dismiss.mutate(m.id)}>{t("จัดการแล้ว")}</button>
            <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" disabled={busy} onClick={() => retry.mutate(m.id)}>{t("ส่งอีกครั้ง")}</button>
          </div>
        </section>
      ))}
    </>
  );
}
