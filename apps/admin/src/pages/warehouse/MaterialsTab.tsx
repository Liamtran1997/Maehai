import { reveal } from "../../lib/reveal";
import { CardTable } from "../../components/CardTable";
import { Perm } from "@maehai/api-client";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { BusyButton } from "../../components/BusyButton";
import { STOCK_KEYS, useRefresh } from "../../lib/queries";
import { ErrorNotice } from "../../components/Notice";
import { api, unwrap } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useMaterials, type MatRow } from "./shared";
import { t, label } from "../../i18n";

export function MaterialsTab() {
  const reload = useRefresh();
  const { can } = useAuth();
  const mats = useMaterials();
  const [editing, setEditing] = useState<MatRow | null>(null);
  const [form, setForm] = useState({ code: "", name: "", kind: "material", unit: "", low: "", note: "" });
  const refresh = () => reload(...STOCK_KEYS);
  const save = useMutation({
    mutationFn: async () => {
      const body = { name: form.name, kind: form.kind, low_stock_threshold: form.low.trim() || null, note: form.note, is_active: true };
      if (editing) return unwrap(await api.PUT("/api/admin/inventory/materials/{code}", { params: { path: { code: editing.code } }, body: { ...body, is_active: editing.is_active } }));
      return unwrap(await api.POST("/api/admin/inventory/materials", { body: { ...body, code: form.code, unit: form.unit, low_stock_threshold: body.low_stock_threshold } }));
    },
    onSuccess: () => { setEditing(null); setForm({ code: "", name: "", kind: "material", unit: "", low: "", note: "" }); refresh(); },
  });
  const onSubmit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <div className="cols cols--2-1" style={{ alignItems: "start" }}>
      <CardTable>
          <thead><tr><th>{t("รายการ")}</th><th>{t("ประเภท")}</th><th>{t("หน่วย")}</th><th>{t("เตือนเมื่อเหลือ")}</th><th /></tr></thead>
          <tbody>
            {mats.data?.map((m) => (
              <tr key={m.code} className={editing?.code === m.code ? "sel" : ""}>
                <td><span className="bold">{m.name}</span><br /><span className="xs ink-muted">{m.code}</span></td>
                <td>{label("MaterialKind", m.kind)}</td>
                <td>{m.unit}</td>
                <td className="num">{m.low_stock_threshold ?? "—"}</td>
                <td>{can(Perm.INVENTORY_RECEIVE) && <button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { setEditing(m); setForm({ code: m.code, name: m.name, kind: m.kind, unit: m.unit, low: m.low_stock_threshold ?? "", note: m.note }); }}>{t("แก้ไข")}</button>}</td>
              </tr>
            ))}
            {mats.data?.length === 0 && <tr><td colSpan={5} className="ink-muted">{t("ยังไม่มีวัตถุดิบหรือวัสดุ")}</td></tr>}
          </tbody>
        </CardTable>
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        {can(Perm.INVENTORY_RECEIVE) && (
          <form key={editing?.code ?? "new"} ref={editing ? reveal : undefined} className="apanel" onSubmit={onSubmit}>
            <div className="apanel-head"><h2>{editing ? t("แก้ไขรายการ") : t("เพิ่มวัตถุดิบหรือวัสดุ")}</h2>{editing && <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setEditing(null)}>{t("ยกเลิก")}</button>}</div>
            <div className="mh-field"><label className="mh-label" htmlFor="mn">{t("ชื่อ")}</label><input className="mh-input" id="mn" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            {!editing && <div className="mh-field"><label className="mh-label" htmlFor="mc">{t("รหัส (a-z ตัวเลข ขีดกลาง)")}</label><input className="mh-input" id="mc" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toLowerCase() })} required pattern="[a-z0-9][a-z0-9\-]+" /></div>}
            <div className="form-grid">
              <div className="mh-field"><label className="mh-label" htmlFor="mk">{t("ประเภท")}</label>
                <select className="mh-select" id="mk" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                  <option value="material">{t("วัตถุดิบ")}</option><option value="supply">{t("วัสดุ/บรรจุภัณฑ์")}</option><option value="other">{t("อื่นๆ")}</option>
                </select></div>
              {!editing && <div className="mh-field"><label className="mh-label" htmlFor="mu">{t("หน่วย")}</label><input className="mh-input" id="mu" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder={t("กก., ชิ้น, ถุง")} required /></div>}
              <div className="mh-field"><label className="mh-label" htmlFor="ml">{t("เตือนเมื่อเหลือ")}</label><input className="mh-input num" id="ml" inputMode="decimal" value={form.low} onChange={(e) => setForm({ ...form, low: e.target.value })} /></div>
            </div>
            <div className="mh-field"><label className="mh-label" htmlFor="mnote">{t("หมายเหตุ")}</label><input className="mh-input" id="mnote" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
            {editing?.in_use && <p className="xs ink-muted">{t("หน่วยเปลี่ยนไม่ได้แล้ว เพราะมีการเคลื่อนไหวแล้ว")}</p>}
            <ErrorNotice error={save.error} />
            <BusyButton busy={save.isPending}>{t("บันทึก")}</BusyButton>
          </form>
        )}
      </div>
    </div>
  );
}
