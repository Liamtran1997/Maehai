import { reveal } from "../../lib/reveal";
import { CardTable } from "../../components/CardTable";
import { SourceKind } from "@maehai/api-client";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { SOURCE_KINDS } from "../../lib/options";
import { Options } from "../../components/Options";
import { BusyButton } from "../../components/BusyButton";
import { KEY, useRefresh } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useSources } from "./shared";
import { t, label } from "../../i18n";

export function SourcesTab() {
  const reload = useRefresh();
  const sources = useSources();
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", kind: SourceKind.BUY as string, phone: "", note: "", is_active: true });
  const save = useMutation({
    mutationFn: async () => {
      const body = { name: form.name, kind: form.kind, phone: form.phone, note: form.note, is_active: form.is_active };
      if (editing) return unwrap(await api.PUT("/api/admin/inventory/sources/{source_id}", { params: { path: { source_id: editing } }, body }));
      return unwrap(await api.POST("/api/admin/inventory/sources", { body }));
    },
    onSuccess: () => { setEditing(null); setForm({ name: "", kind: SourceKind.BUY as string, phone: "", note: "", is_active: true }); reload(KEY.sources); },
  });
  const onSubmit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <div className="cols cols--2-1" style={{ alignItems: "start" }}>
      <CardTable>
          <thead><tr><th>{t("แหล่งสินค้า")}</th><th>{t("ประเภท")}</th><th>{t("สถานะ")}</th><th /></tr></thead>
          <tbody>
            {sources.data?.map((s) => (
              <tr key={s.id} className={editing === s.id ? "sel" : ""}>
                <td><span className="bold">{s.name}</span>{s.phone && <><br /><span className="xs ink-muted">{s.phone}</span></>}</td>
                <td>{label("SourceKind", s.kind)}</td>
                <td>{s.is_active ? t("ใช้งาน") : t("ซ่อนอยู่")}</td>
                <td><button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { setEditing(s.id); setForm({ name: s.name, kind: s.kind, phone: s.phone, note: s.note, is_active: s.is_active }); }}>{t("แก้ไข")}</button></td>
              </tr>
            ))}
            {sources.data?.length === 0 && <tr><td colSpan={4} className="ink-muted">{t("ยังไม่มีแหล่งสินค้า")}</td></tr>}
          </tbody>
        </CardTable>
      <form key={editing ?? "new"} ref={editing ? reveal : undefined} className="apanel" onSubmit={onSubmit}>
        <div className="apanel-head"><h2>{editing ? t("แก้ไขแหล่งสินค้า") : t("เพิ่มแหล่งสินค้า")}</h2>{editing && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setEditing(null)}>{t("ยกเลิก")}</button>}</div>
        <div className="mh-field"><label className="mh-label" htmlFor="sn">{t("ชื่อ")}</label><input className="mh-input" id="sn" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
        <div className="form-grid">
          <div className="mh-field"><label className="mh-label" htmlFor="sk">{t("ประเภท")}</label>
            <select className="mh-select" id="sk" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <Options items={SOURCE_KINDS} />
            </select></div>
          <div className="mh-field"><label className="mh-label" htmlFor="sp">{t("เบอร์โทร")}</label><input className="mh-input" id="sp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        </div>
        <div className="mh-field"><label className="mh-label" htmlFor="sno">{t("หมายเหตุ")}</label><input className="mh-input" id="sno" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
        {editing && <label className="mh-row" style={{ gap: 8 }}><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> {t("ใช้งานอยู่")}</label>}
        <ErrorNotice error={save.error} />
        <BusyButton busy={save.isPending}>{t("บันทึก")}</BusyButton>
      </form>
    </div>
  );
}
