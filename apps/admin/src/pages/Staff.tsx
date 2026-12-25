import { reveal } from "../lib/reveal";
import { CardTable } from "../components/CardTable";
import { type AuditAction, BranchKind, Role } from "@maehai/api-client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { auditText } from "../lib/auditText";
import { BusyButton } from "../components/BusyButton";
import { KEY, useRefresh } from "../lib/queries";
import { ErrorNotice } from "../components/Notice";
import { api, unwrap, type StaffMember } from "../lib/api";
import { AUDIT_LABEL } from "../lib/auditLabels";
import { useAuth } from "../lib/auth";
import { showDateTime } from "../lib/datetime";
import { t, label } from "../i18n";

const when = (iso?: string | null) => showDateTime(iso, t("ยังไม่เคยเข้า"));

type Form = { id?: number; username: string; display_name: string; role: string; password: string; is_active: boolean; branch_codes: string[] };

// Roles that work with particular places. Owners and managers see every place, so no branch is picked for them.
const PLACE_ROLES: string[] = [Role.BRANCH_MANAGER, Role.WAREHOUSE, Role.SALES];

export function Staff() {
  const reload = useRefresh();
  const { user } = useAuth();
  const [tab, setTab] = useState<"people" | "roles" | "audit">("people");
  const staff = useQuery({ queryKey: [KEY.staff], queryFn: async () => unwrap(await api.GET("/api/admin/staff")) });
  const roles = useQuery({ queryKey: [KEY.roles], queryFn: async () => unwrap(await api.GET("/api/admin/roles")) });
  const branches = useQuery({ queryKey: [KEY.branches], queryFn: async () => unwrap(await api.GET("/api/admin/inventory/branches")) });
  const audit = useQuery({ queryKey: [KEY.audit], enabled: tab === "audit", queryFn: async () => unwrap(await api.GET("/api/admin/audit", { params: { query: { limit: 200 } } })) });
  const [form, setForm] = useState<Form | null>(null);
  const [resetFor, setResetFor] = useState<StaffMember | null>(null);
  const [resetPw, setResetPw] = useState("");
  const refresh = () => reload(KEY.staff, KEY.audit);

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
  const [phoneFor, setPhoneFor] = useState<StaffMember | null>(null);
  const resetTwoStep = useMutation({ meta: { done: t("ปิดการยืนยันสองขั้นตอนแล้ว") },
    mutationFn: async (id: number) => unwrap(await api.POST("/api/admin/staff/{user_id}/reset-two-step", { params: { path: { user_id: id } } })),
    onSuccess: () => { setPhoneFor(null); refresh(); },
  });
  const onSubmit = (e: FormEvent) => { e.preventDefault(); if (form) save.mutate(form); };
  const open = (f: Form) => { save.reset(); setForm(f); };
  const roleDesc = form && label("RoleDescription", form.role);

  return (
    <>
      <div className="page-head">
        <div><h1>{t("พนักงานและสิทธิ์")}</h1><p>{t("บัญชีพนักงาน ตารางสิทธิ์ และประวัติการใช้งาน")}</p></div>
        <div className="actions">
          <button className="mh-btn mh-btn--primary mh-btn--sm" onClick={() => open({ username: "", display_name: "", role: Role.SALES, password: "", is_active: true, branch_codes: [] })}>{t("เพิ่มพนักงาน")}</button>
        </div>
      </div>
      <div className="list-tabs" role="group" aria-label={t("หัวข้อ")}>
        <button type="button" className="tab" aria-pressed={tab === "people"} onClick={() => setTab("people")}>{t("พนักงาน")}</button>
        <button type="button" className="tab" aria-pressed={tab === "roles"} onClick={() => setTab("roles")}>{t("ตารางสิทธิ์")}</button>
        <button type="button" className="tab" aria-pressed={tab === "audit"} onClick={() => setTab("audit")}>{t("ประวัติการใช้งาน")}</button>
      </div>
      <ErrorNotice error={staff.error ?? reset.error} />

      {tab === "people" && (
        <div className="cols cols--2-1 cols--list" style={{ alignItems: "start" }}>
          <CardTable>
              <thead><tr><th>{t("พนักงาน")}</th><th>{t("ตำแหน่ง")}</th><th>{t("เข้าล่าสุด")}</th><th>{t("สถานะ")}</th><th /></tr></thead>
              <tbody>
                {staff.data?.map((s) => (
                  <tr key={s.id} className={form?.id === s.id ? "sel" : ""}>
                    <td><span className="bold">{s.display_name || s.username}</span><br /><span className="xs ink-muted">{s.username}{s.username === user?.username ? t(" (คุณ)") : ""}</span></td>
                    <td>{label("Role", s.role)}{s.branch_codes.length > 0 && <><br /><span className="xs ink-muted">{s.branch_codes.map((c) => branches.data?.find((b) => b.code === c)?.name ?? c).join(", ")}</span></>}{s.is_active && PLACE_ROLES.includes(s.role) && s.branch_codes.length === 0 && <><br /><span className="mh-status mh-status--cancel" data-glyph="!">{t("ยังไม่ได้กำหนดสาขา จะไม่เห็นคำสั่งซื้อและสต็อก")}</span></>}</td>
                    <td className="xs">{when(s.last_login)}</td>
                    <td>
                      {!s.is_active ? <span className="mh-status mh-status--cancel" data-glyph="✕">{t("ปิดบัญชี")}</span>
                        : s.must_change_password ? <span className="mh-status mh-status--wait" data-glyph="○">{t("รอตั้งรหัสผ่าน")}</span>
                        : <span className="mh-status mh-status--done" data-glyph="●">{t("ใช้งานอยู่")}</span>}
                      {s.two_step && <><br /><span className="xs ink-muted">{t("ยืนยันสองขั้นตอน")}</span></>}
                    </td>
                    <td className="mh-row" style={{ gap: 8 }}>
                      <button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => open({ id: s.id, username: s.username, display_name: s.display_name, role: s.role, password: "", is_active: s.is_active, branch_codes: s.branch_codes })}>{t("แก้ไข")}</button>
                      {s.username !== user?.username && <button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { reset.reset(); setResetFor(s); setResetPw(""); }}>{t("รีเซ็ตรหัสผ่าน")}</button>}
                      {s.username !== user?.username && s.two_step && <button className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { resetTwoStep.reset(); setPhoneFor(s); }}>{t("ทำโทรศัพท์หาย")}</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </CardTable>

          <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
            {phoneFor && (
              <section key={phoneFor.id} ref={reveal} className="apanel" role="alert">
                <h2>{t("ทำโทรศัพท์หาย")}: {phoneFor.username}</h2>
                <p className="sm">{t("ปิดการยืนยันสองขั้นตอนของบัญชีนี้ ให้เข้าด้วยรหัสผ่านอย่างเดียวจนกว่าจะตั้งใหม่ โทรหรือเจอตัวก่อน ให้แน่ใจว่าเป็นเจ้าของบัญชีจริง")}</p>
                <ErrorNotice error={resetTwoStep.error} />
                <div className="mh-row" style={{ gap: 8 }}><button type="button" className="mh-btn mh-btn--danger mh-btn--sm" disabled={resetTwoStep.isPending} onClick={() => resetTwoStep.mutate(phoneFor.id)}>{t("ปิดให้บัญชีนี้")}</button><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setPhoneFor(null)}>{t("ไม่เปลี่ยน")}</button></div>
              </section>
            )}
            {resetFor && (
              <form key={resetFor.id} ref={reveal} className="apanel" onSubmit={(e) => { e.preventDefault(); reset.mutate(); }}>
                <div className="apanel-head"><h2>{t("รีเซ็ตรหัสผ่าน")} {resetFor.username}</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setResetFor(null)}>{t("ปิด")}</button></div>
                <div className="mh-field"><label className="mh-label" htmlFor="rp">{t("รหัสผ่านชั่วคราวใหม่")}</label><input className="mh-input" id="rp" type="text" autoComplete="off" value={resetPw} onChange={(e) => setResetPw(e.target.value)} required minLength={10} /><span className="mh-help">{t("ส่งให้พนักงานทางช่องทางส่วนตัว เขาจะถูกออกจากระบบทุกอุปกรณ์และต้องตั้งรหัสใหม่ตอนเข้าครั้งหน้า")}</span></div>
                <ErrorNotice error={reset.error} />
                <button className="mh-btn mh-btn--primary" type="submit" disabled={reset.isPending}>{t("รีเซ็ต")}</button>
              </form>
            )}
            {form && (
              <form key={form.id ?? "new"} ref={reveal} className="apanel" onSubmit={onSubmit}>
                <div className="apanel-head"><h2>{form.id ? t("แก้ไขพนักงาน") : t("เพิ่มพนักงาน")}</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setForm(null)}>{t("ปิด")}</button></div>
                <div className="mh-field"><label className="mh-label" htmlFor="su">{t("ชื่อผู้ใช้")}</label><input className="mh-input" id="su" value={form.username} disabled={!!form.id} onChange={(e) => setForm({ ...form, username: e.target.value })} required minLength={3} maxLength={30} autoCapitalize="none" /><span className="mh-help">{t("a-z ตัวเลข จุด ขีดกลาง ขีดล่าง ตั้งแล้วเปลี่ยนไม่ได้")}</span></div>
                <div className="mh-field"><label className="mh-label" htmlFor="sd">{t("ชื่อที่แสดง")}</label><input className="mh-input" id="sd" value={form.display_name} maxLength={80} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></div>
                <div className="mh-field">
                  <label className="mh-label" htmlFor="sr">{t("ตำแหน่ง")}</label>
                  <select className="mh-select" id="sr" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{roles.data?.roles.map((r) => <option key={r.key} value={r.key}>{label("Role", r.key)}</option>)}</select>
                  {roleDesc && <span className="mh-help">{roleDesc}</span>}
                </div>
                {PLACE_ROLES.includes(form.role) && (
                  <div className="mh-field">
                    <span className="mh-label">{form.role === Role.BRANCH_MANAGER ? t("สาขาที่ดูแล (เลือกหนึ่งสาขา)") : t("สาขาที่ทำงาน")}</span>
                    {branches.data?.filter((b) => form.role !== Role.BRANCH_MANAGER || b.kind === BranchKind.STORE).map((b) => (
                      <label key={b.code} className="mh-row" style={{ gap: 8 }}>
                        <input type={form.role === Role.BRANCH_MANAGER ? "radio" : "checkbox"} name="sb" checked={form.branch_codes.includes(b.code)}
                          onChange={(e) => setForm({ ...form, branch_codes: form.role === Role.BRANCH_MANAGER ? [b.code] : e.target.checked ? [...form.branch_codes, b.code] : form.branch_codes.filter((c) => c !== b.code) })} />
                        {b.name}{b.kind === BranchKind.CENTRAL ? t(" (คลังกลาง)") : ""}
                      </label>
                    ))}
                    <span className="mh-help">{form.role === Role.BRANCH_MANAGER ? t("ผู้จัดการสาขารับของเข้าสาขาและดูแลสาขานี้เท่านั้น") : t("เห็นและทำรายการเฉพาะสาขาที่เลือก")}</span>
                  </div>
                )}
                {!form.id && <div className="mh-field"><label className="mh-label" htmlFor="sp">{t("รหัสผ่านชั่วคราว")}</label><input className="mh-input" id="sp" type="text" autoComplete="off" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={10} /><span className="mh-help">{t("อย่างน้อย 10 ตัวอักษร พนักงานต้องตั้งรหัสใหม่ตอนเข้าครั้งแรก")}</span></div>}
                {form.id && <label className="mh-row" style={{ gap: 8 }}><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} style={{ width: 20, height: 20, accentColor: "var(--leaf)" }} /> {t("เปิดใช้งานบัญชี")}</label>}
                {form.id && !form.is_active && <div className="notice notice--warn"><p>{t("ปิดบัญชีแล้ว พนักงานจะถูกออกจากระบบทันที ประวัติที่เขาทำไว้ยังอยู่")}</p></div>}
                <ErrorNotice error={save.error} />
                <BusyButton busy={save.isPending}>{t("บันทึก")}</BusyButton>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === "roles" && roles.data && (
        <div className="mh-tablewrap">
          <table className="mh-table">
            <thead>
              <tr><th>{t("สิทธิ์")}</th>{roles.data.roles.map((r) => <th key={r.key} style={{ textAlign: "center" }}>{label("Role", r.key)}</th>)}</tr>
            </thead>
            <tbody>
              {roles.data.permissions.map((p) => (
                <tr key={p}>
                  <td style={{ whiteSpace: "normal", minWidth: 260 }}>{label("Perm", p)}</td>
                  {roles.data.roles.map((r) => {
                    const yes = r.permissions.includes(p);
                    return <td key={r.key} style={{ textAlign: "center", color: yes ? "var(--success)" : "var(--ink-muted)" }}><span aria-label={yes ? t("ทำได้") : t("ทำไม่ได้")}>{yes ? "✓" : "—"}</span></td>;
                  })}
                </tr>
              ))}
              <tr><td className="bold">{t("ภาพรวม")}</td>{roles.data.roles.map((r) => <td key={r.key} className="xs ink-muted" style={{ whiteSpace: "normal", minWidth: 150 }}>{label("RoleDescription", r.key)}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}

      {tab === "audit" && (
        <CardTable>
            <thead><tr><th>{t("เมื่อ")}</th><th>{t("ใคร")}</th><th>{t("ทำอะไร")}</th><th>{t("รายการ")}</th><th>{t("รายละเอียด")}</th><th>IP</th></tr></thead>
            <tbody>
              {audit.data?.map((a, i) => (
                <tr key={i}>
                  <td className="xs">{when(a.created_at)}</td><td>{a.actor}</td><td>{AUDIT_LABEL[a.action as AuditAction] ?? a.action}</td>
                  <td className="mh-code">{a.target}</td><td style={{ whiteSpace: "normal", maxWidth: 320 }}>{auditText(a)}</td><td className="xs ink-muted">{a.ip}</td>
                </tr>
              ))}
              {audit.data?.length === 0 && <tr><td colSpan={6} className="ink-muted">{t("ยังไม่มีประวัติ")}</td></tr>}
            </tbody>
          </CardTable>
      )}
    </>
  );
}
