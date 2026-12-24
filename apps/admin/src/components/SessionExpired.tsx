import { useEffect, useRef, useState, type FormEvent } from "react";
import { t } from "../i18n";
import { useAuth } from "../lib/auth";
import { BusyButton } from "./BusyButton";
import { ErrorNotice } from "./Notice";

/** Signing in again without leaving the page. Only for the same person: someone else signs out first. */
export function SessionExpired() {
  const { user, login, logout } = useAuth();
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); d?.querySelector<HTMLInputElement>("#se-p")?.focus(); }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("p"));
    setBusy(true); setError(null);
    try { await login(user!.username, password); }
    catch (err) { setError(err); setBusy(false); }
  }

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="se-h" onCancel={(e) => e.preventDefault()}>
      <form className="dialog__in" onSubmit={onSubmit}>
        <h2 id="se-h">{t("หมดเวลาเข้าสู่ระบบ")}</h2>
        <p className="sm">{t("ข้อมูลที่กรอกไว้ยังอยู่ ใส่รหัสผ่านอีกครั้ง แล้วกดบันทึกใหม่")}</p>
        <div className="mh-field"><label className="mh-label" htmlFor="se-u">{t("ชื่อผู้ใช้")}</label><input className="mh-input" id="se-u" autoComplete="username" readOnly value={user?.username ?? ""} /></div>
        <div className="mh-field"><label className="mh-label" htmlFor="se-p">{t("รหัสผ่าน")}</label><input className="mh-input" id="se-p" name="p" type="password" autoComplete="current-password" required /></div>
        <ErrorNotice error={error} />
        <BusyButton busy={busy} busyText={t("กำลังเข้าสู่ระบบ…")}>{t("เข้าสู่ระบบ")}</BusyButton>
        <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => void logout()}>{t("ออกจากระบบ")}</button>
      </form>
    </dialog>
  );
}
