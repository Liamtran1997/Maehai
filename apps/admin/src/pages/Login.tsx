import { BrandLogo } from "@maehai/ui";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { BusyButton } from "../components/BusyButton";
import { CodeField, useCodeStep } from "../components/CodeField";
import { useAuth } from "../lib/auth";
import { LangSwitch } from "../components/LangSwitch";
import { ErrorNotice } from "../components/Notice";
import { t } from "../i18n";

export function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  // Where to go after signing in: the page that was asked for before the login redirect, else the home page.
  const from = (location.state as { from?: string } | null)?.from ?? "/";
  const [error, setError] = useState<unknown>(null);
  const step = useCodeStep();
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={from} replace />;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try { await login(String(f.get("u")), String(f.get("p")), String(f.get("code") ?? "")); nav(from, { replace: true }); }
    catch (err) { setError(step.refused(err)); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={onSubmit} className="panel" style={{ width: "calc(100% - 32px)", maxWidth: 380, margin: "10vh auto", gap: 16 }}>
      <div className="brand" style={{ marginRight: 0 }}><BrandLogo src={`${import.meta.env.BASE_URL}brand/logo.png`} height={48} alt={t("หมูยอแม่ฮาย")} /> <span className="tag">{t("หลังบ้าน")}</span><LangSwitch /></div>
      <h1 style={{ font: "500 24px/1.4 var(--font-display)" }}>{t("เข้าสู่ระบบ")}</h1>
      <div className="mh-field"><label className="mh-label" htmlFor="u">{t("ชื่อผู้ใช้")}</label><input className="mh-input" id="u" name="u" autoComplete="username" required autoFocus readOnly={step.needed} /></div>
      <div className="mh-field"><label className="mh-label" htmlFor="p">{t("รหัสผ่าน")}</label><input className="mh-input" id="p" name="p" type="password" autoComplete="current-password" required /></div>
      {step.needed && <CodeField id="code" />}
      <ErrorNotice error={error} />
      <BusyButton busy={busy} busyText={t("กำลังเข้าสู่ระบบ…")}>{t("เข้าสู่ระบบ")}</BusyButton>
    </form>
  );
}
