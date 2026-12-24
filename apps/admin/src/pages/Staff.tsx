import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap, type StaffMember } from "../lib/api";
import { useAuth } from "../lib/auth";
import { locale, t } from "../i18n";

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }) : t("ยังไม่เคยเข้า"));

const ACTION_LABEL: Record<string, string> = {
  "staff.create": t("เพิ่มพนักงาน"), "staff.update": t("แก้ไขพนักงาน"), "staff.reset_password": t("รีเซ็ตรหัสผ่าน"), "password.change": t("เปลี่ยนรหัสผ่านตัวเอง"),
  "price.change": t("แก้ราคา"), "product.create": t("เพิ่มสินค้า"), "promotion.create": t("สร้างโปรโมชัน"), "promotion.update": t("แก้โปรโมชัน"),
  "promotion.end": t("ปิดโปรโมชัน"), "promotion.delete": t("ลบโปรโมชัน"), "coupon.create": t("สร้างโค้ด"), "coupon.update": t("แก้โค้ด"),
  "coupon.end": t("ปิดโค้ด"), "inventory.import": t("นำเข้าสต็อกจากไฟล์"), "inventory.level_settings": t("ตั้งโควตาออนไลน์/จุดเตือนสต็อก"), "inventory.track": t("เปิด/ปิดการนับสต็อก"), "inventory.waste_over_limit": t("ตัดของเสียเกินวงเงิน"),
  "inventory.substitute_receive": t("รับของแทน"), "coupon.delete": t("ลบโค้ด"), "order.cancel_paid": t("ยกเลิกคำสั่งซื้อที่ชำระแล้ว"), "order.refund": t("บันทึกการคืนเงิน"),
};

type Form = { id?: number; username: string; display_name: string; role: string; password: string; is_active: boolean; branch_codes: string[] };

// Roles that work with particular places. Owners and managers see every place, so no branch is picked for them.
const PLACE_ROLES = ["branch_manager", "warehouse", "sales"];

export function Staff() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [tab, setTab] = useState<"people" | "roles" | "audit">("people");
  const staff = useQuery({ queryKey: ["staff"], queryFn: async () => unwrap(await api.GET("/api/admin/staff")) });
  const roles = useQuery({ queryKey: ["roles"], queryFn: async () => unwrap(await api.GET("/api/admin/roles")) });
  const branches = useQuery({ queryKey: ["branches"], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/branches")) });
  const audit = useQuery({ queryKey: ["audit"], enabled: tab === "audit", queryFn: async () => unwrap(await api.GET("/api/admin/audit", { params: { query: { limit: 200 } } })) });
  const [form, setForm] = useState<Form | null>(null);
  const [resetFor, setResetFor] = useState<StaffMember | null>(null);
  const [resetPw, setResetPw] = useState("");
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["staff"] }); void qc.invalidateQueries({ queryKey: ["audit"] }); };

  const save = useMutation({
    mutationFn: async (f: Form) => f.id
      ? unwrap(await api.PUT("/api/admin/staff/{user_id}", { params: { path: { user_id: f.id } }, body: { display_name: f.display_name, role: f.role, is_active: f.is_active, branch_codes: f.branch_codes } }))
      : unwrap(await api.POST("/api/admin/staff", { body: { username: f.username, display_name: f.display_name, role: f.role, password: f.password, branch_codes: f.branch_codes } })),
    onSuccess: () => { setForm(null); refresh(); },
  });
  const reset = useMutation({
    mutationFn: async () => unwrap(await api.POST("/api/admin/staff/{user_id}/reset-password", { params: { path: { user_id: resetFor!.id } }, body: { password: resetPw } })),
    onSuccess: () => { setResetFor(null); setResetPw(""); refresh(); },
  });
  const onSubmit = (e: FormEvent) => { e.preventDefault(); if (form) save.mutate(form); };
  const open = (f: Form) => { save.reset(); setForm(f); };
  const roleDesc = roles.data?.roles.find((r) => r.key === form?.role)?.description;

  return (
    <>
      <div className="page-head">
        <div><h1>{t("พนักงานและสิทธิ์")}</h1><p>{t("บัญชีพนักงาน ตารางสิทธิ์ และประวัติการใช้งาน")}</p></div>
        <div className="actions">
          <button className="mh-btn mh-btn--primary mh-btn--sm" onClick={() => open({ username: "", display_name: "", role: "sales", password: "", is_active: true, branch_codes: [] })}>{t("เพิ่มพนักงาน")}</button>
        </div>
      </div>
      <div className="list-tabs" role="group" aria-label={t("หัวข้อ")}>
        <button type="button" className="tab" aria-pressed={tab === "people"} onClick={() => setTab("people")}>{t("พนักงาน")}</button>
        <button type="button" className="tab" aria-pressed={tab === "roles"} onClick={() => setTab("roles")}>{t("ตารางสิทธิ์")}</button>
        <button type="button" className="tab" aria-pressed={tab === "audit"} onClick={() => setTab("audit")}>{t("ประวัติการใช้งาน")}</button>
      </div>
      <ErrorNotice error={staff.error ?? reset.error} />

      {tab === "people" && (
        <div className="cols cols--2-1" style={{ alignItems: "start" }}>
          <div className="mh-tablewrap">
            <table className="mh-table">
              <thead><tr><th>{t("พนักงาน")}</th><th>{t("ตำแหน่ง")}</th><th>{t("เข้าล่าสุด")}</th><th>{t("สถานะ")}</th><th /></tr></thead>
              <tbody>
                {staff.data?.map((s) => (
                  <tr key={s.id} className={form?.id === s.id ? "sel" : ""}>
                    <td><span className="bold">{s.display_name || s.username}</span><br /><span className="xs ink-muted">{s.username}{s.username === user?.username ? t(" (คุณ)") : ""}</span></td>
                    <td>{s.role_label}{s.branch_codes.length > 0 && <><br /><span className="xs ink-muted">{s.branch_codes.map((c) => branches.data?.find((b) => b.code === c)?.name ?? c).join(", ")}</span></>}{s.is_active && PLACE_ROLES.includes(s.role) && s.branch_codes.length === 0 && <><br /><span className="mh-status mh-status--cancel" data-glyph="!">{t("ยังไม่ได้กำหนดสาขา จะไม่เห็นคำสั่งซื้อและสต็อก")}</span></>}</td>
                    <td className="xs">{when(s.last_login)}</td>
                    <td>
                      {!s.is_active ? <span className="mh-status mh-status--cancel" data-glyph="✕">{t("ปิดบัญชี")}</span>
                        : s.must_change_password ? <span className="mh-status mh-status--wait" data-glyph="○">{t("รอตั้งรหัสผ่าน")}</span>
                        : <span className="mh-status mh-status--done" data-glyph="●">{t("ใช้งานอยู่")}</span>}
                    </td>
                    <td className="mh-row" style={{ gap: 8 }}>
                      <button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => open({ id: s.id, username: s.username, display_name: s.display_name, role: s.role, password: "", is_active: s.is_active, branch_codes: s.branch_codes })}>{t("แก้ไข")}</button>
                      {s.username !== user?.username && <button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { reset.reset(); setResetFor(s); setResetPw(""); }}>{t("รีเซ็ตรหัสผ่าน")}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
            {resetFor && (
              <form className="apanel" onSubmit={(e) => { e.preventDefault(); reset.mutate(); }}>
                <div className="apanel-head"><h2>{t("รีเซ็ตรหัสผ่าน")} {resetFor.username}</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setResetFor(null)}>{t("ปิด")}</button></div>
                <div className="mh-field"><label className="mh-label" htmlFor="rp">{t("รหัสผ่านชั่วคราวใหม่")}</label><input className="mh-input" id="rp" type="text" autoComplete="off" value={resetPw} onChange={(e) => setResetPw(e.target.value)} required minLength={10} /><span className="mh-help">{t("ส่งให้พนักงานทางช่องทางส่วนตัว เขาจะถูกออกจากระบบทุกอุปกรณ์และต้องตั้งรหัสใหม่ตอนเข้าครั้งหน้า")}</span></div>
                <ErrorNotice error={reset.error} />
                <button className="mh-btn mh-btn--primary" type="submit" disabled={reset.isPending}>{t("รีเซ็ต")}</button>
              </form>
            )}
            {form && (
              <form className="apanel" onSubmit={onSubmit}>
                <div className="apanel-head"><h2>{form.id ? t("แก้ไขพนักงาน") : t("เพิ่มพนักงาน")}</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setForm(null)}>{t("ปิด")}</button></div>
                <div className="mh-field"><label className="mh-label" htmlFor="su">{t("ชื่อผู้ใช้")}</label><input className="mh-input" id="su" value={form.username} disabled={!!form.id} onChange={(e) => setForm({ ...form, username: e.target.value })} required minLength={3} maxLength={30} autoCapitalize="none" /><span className="mh-help">{t("a-z ตัวเลข จุด ขีดกลาง ขีดล่าง ตั้งแล้วเปลี่ยนไม่ได้")}</span></div>
                <div className="mh-field"><label className="mh-label" htmlFor="sd">{t("ชื่อที่แสดง")}</label><input className="mh-input" id="sd" value={form.display_name} maxLength={80} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></div>
                <div className="mh-field">
                  <label className="mh-label" htmlFor="sr">{t("ตำแหน่ง")}</label>
                  <select className="mh-select" id="sr" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{roles.data?.roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
                  {roleDesc && <span className="mh-help">{roleDesc}</span>}
                </div>
                {PLACE_ROLES.includes(form.role) && (
                  <div className="mh-field">
                    <span className="mh-label">{form.role === "branch_manager" ? t("สาขาที่ดูแล (เลือกหนึ่งสาขา)") : t("สาขาที่ทำงาน")}</span>
                    {branches.data?.filter((b) => form.role !== "branch_manager" || b.kind === "store").map((b) => (
                      <label key={b.code} className="mh-row" style={{ gap: 8 }}>
                        <input type={form.role === "branch_manager" ? "radio" : "checkbox"} name="sb" checked={form.branch_codes.includes(b.code)}
                          onChange={(e) => setForm({ ...form, branch_codes: form.role === "branch_manager" ? [b.code] : e.target.checked ? [...form.branch_codes, b.code] : form.branch_codes.filter((c) => c !== b.code) })} />
                        {b.name}{b.kind === "central" ? t(" (คลังกลาง)") : ""}
                      </label>
                    ))}
                    <span className="mh-help">{form.role === "branch_manager" ? t("ผู้จัดการสาขารับของเข้าสาขาและดูแลสาขานี้เท่านั้น") : t("เห็นและทำรายการเฉพาะสาขาที่เลือก")}</span>
                  </div>
                )}
                {!form.id && <div className="mh-field"><label className="mh-label" htmlFor="sp">{t("รหัสผ่านชั่วคราว")}</label><input className="mh-input" id="sp" type="text" autoComplete="off" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={10} /><span className="mh-help">{t("อย่างน้อย 10 ตัวอักษร พนักงานต้องตั้งรหัสใหม่ตอนเข้าครั้งแรก")}</span></div>}
                {form.id && <label className="mh-row" style={{ gap: 8 }}><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} style={{ width: 20, height: 20, accentColor: "var(--leaf)" }} /> {t("เปิดใช้งานบัญชี")}</label>}
                {form.id && !form.is_active && <div className="notice notice--warn"><p>{t("ปิดบัญชีแล้ว พนักงานจะถูกออกจากระบบทันที ประวัติที่เขาทำไว้ยังอยู่")}</p></div>}
                <ErrorNotice error={save.error} />
                <button className="mh-btn mh-btn--primary" type="submit" disabled={save.isPending}>{save.isPending ? t("กำลังบันทึก…") : t("บันทึก")}</button>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === "roles" && roles.data && (
        <div className="mh-tablewrap">
          <table className="mh-table">
            <thead>
              <tr><th>{t("สิทธิ์")}</th>{roles.data.roles.map((r) => <th key={r.key} style={{ textAlign: "center" }}>{r.label}</th>)}</tr>
            </thead>
            <tbody>
              {roles.data.permissions.map((p) => (
                <tr key={p.key}>
                  <td style={{ whiteSpace: "normal", minWidth: 260 }}>{p.label}</td>
                  {roles.data.roles.map((r) => {
                    const yes = r.permissions.includes(p.key);
                    return <td key={r.key} style={{ textAlign: "center", color: yes ? "var(--success)" : "var(--ink-muted)" }}><span aria-label={yes ? t("ทำได้") : t("ทำไม่ได้")}>{yes ? "✓" : "—"}</span></td>;
                  })}
                </tr>
              ))}
              <tr><td className="bold">{t("ภาพรวม")}</td>{roles.data.roles.map((r) => <td key={r.key} className="xs ink-muted" style={{ whiteSpace: "normal", minWidth: 150 }}>{r.description}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}

      {tab === "audit" && (
        <div className="mh-tablewrap">
          <table className="mh-table">
            <thead><tr><th>{t("เมื่อ")}</th><th>{t("ใคร")}</th><th>{t("ทำอะไร")}</th><th>{t("รายการ")}</th><th>{t("รายละเอียด")}</th><th>IP</th></tr></thead>
            <tbody>
              {audit.data?.map((a, i) => (
                <tr key={i}>
                  <td className="xs">{when(a.created_at)}</td><td>{a.actor}</td><td>{ACTION_LABEL[a.action] ?? a.action}</td>
                  <td className="mh-code">{a.target}</td><td style={{ whiteSpace: "normal", maxWidth: 320 }}>{a.detail}</td><td className="xs ink-muted">{a.ip}</td>
                </tr>
              ))}
              {audit.data?.length === 0 && <tr><td colSpan={6} className="ink-muted">{t("ยังไม่มีประวัติ")}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
