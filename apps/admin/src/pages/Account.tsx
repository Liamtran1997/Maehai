import { useState, type FormEvent } from "react";
import { BusyButton } from "../components/BusyButton";
import { ErrorNotice } from "../components/Notice";
import { TwoStepPanel } from "../components/TwoStepPanel";
import { useAuth } from "../lib/auth";
import { label, t } from "../i18n";

/** Change your own password, and sign in with a code as well. Also shown full-screen to someone with a temporary password. */
export function Account() {
  const { user, changePassword } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);
  const forced = !!user?.must_change_password;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const next = String(f.get("next"));
    setError(null); setDone(false);
    if (next !== String(f.get("again"))) return setError(new Error(t("รหัสผ่านใหม่สองช่องไม่ตรงกัน")));
    setBusy(true);
    try { await changePassword(String(f.get("current")), next); setDone(true); (e.target as HTMLFormElement).reset(); }
    catch (err) { setError(err); }
    finally { setBusy(false); }
  }

  const form = (
    <form onSubmit={onSubmit} className="apanel" style={{ maxWidth: 440, margin: forced ? "8vh auto" : 0, gap: 16 }}>
      <h1 style={{ font: "500 24px/1.4 var(--font-display)" }}>{forced ? t("ตั้งรหัสผ่านใหม่ก่อนเริ่มใช้งาน") : t("เปลี่ยนรหัสผ่าน")}</h1>
      <p className="sm ink-muted">{forced ? t("บัญชีของคุณใช้รหัสผ่านชั่วคราวที่เจ้าของร้านตั้งให้ กรุณาตั้งรหัสผ่านของตัวเอง") : `${user?.display_name} · ${user && label("Role", user.role)}`}</p>
      <div className="mh-field"><label className="mh-label" htmlFor="cur">{t("รหัสผ่านปัจจุบัน")}</label><input className="mh-input" id="cur" name="current" type="password" autoComplete="current-password" required /></div>
      <div className="mh-field"><label className="mh-label" htmlFor="nxt">{t("รหัสผ่านใหม่")}</label><input className="mh-input" id="nxt" name="next" type="password" autoComplete="new-password" required minLength={10} /><span className="mh-help">{t("อย่างน้อย 10 ตัวอักษร ไม่ใช่รหัสที่คาดเดาง่าย ไม่เป็นตัวเลขล้วน และไม่คล้ายชื่อผู้ใช้")}</span></div>
      <div className="mh-field"><label className="mh-label" htmlFor="agn">{t("พิมพ์รหัสผ่านใหม่อีกครั้ง")}</label><input className="mh-input" id="agn" name="again" type="password" autoComplete="new-password" required /></div>
      <ErrorNotice error={error} />
      {done && <div className="notice notice--ok" role="status"><p>{t("เปลี่ยนรหัสผ่านแล้ว อุปกรณ์อื่นที่ล็อกอินอยู่จะถูกออกจากระบบ")}</p></div>}
      <BusyButton busy={busy}>{t("บันทึกรหัสผ่านใหม่")}</BusyButton>
    </form>
  );
  return forced ? form : <>{form}<TwoStepPanel /></>;
}
