import type { Schemas } from "@maehai/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { useState, type FormEvent } from "react";
import { t } from "../i18n";
import { api, unwrap } from "../lib/api";
import { useAuth } from "../lib/auth";
import { KEY } from "../lib/queries";
import { BusyButton } from "./BusyButton";
import { CodeField } from "./CodeField";
import { ErrorNotice } from "./Notice";

const value = (e: FormEvent<HTMLFormElement>, name: string) => { e.preventDefault(); return String(new FormData(e.currentTarget).get(name) ?? ""); };

/** Signing in with a code from the phone as well. Password, then QR and a first code, then the recovery codes. */
export function TwoStepPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [step, setStep] = useState<"idle" | "password" | "off">("idle");
  const [setup, setSetup] = useState<Schemas["TwoStepStartOut"] | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const start = useMutation({ meta: { done: false }, mutationFn: async (password: string) => unwrap(await api.POST("/api/auth/two-step/start", { body: { password } })), onSuccess: (d) => { setSetup(d); setStep("idle"); } });
  const on = useMutation({ meta: { done: t("เปิดการยืนยันสองขั้นตอนแล้ว") }, mutationFn: async (code: string) => unwrap(await api.POST("/api/auth/two-step/on", { body: { code } })),
    onSuccess: (d) => { setCodes(d.recovery_codes); setSetup(null); qc.setQueryData([KEY.me], d.me); } });
  const off = useMutation({ meta: { done: t("ปิดการยืนยันสองขั้นตอนแล้ว") }, mutationFn: async (body: { password: string; code: string }) => unwrap(await api.POST("/api/auth/two-step/off", { body })),
    onSuccess: (me) => { setStep("idle"); qc.setQueryData([KEY.me], me); } });
  const cancel = <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { setStep("idle"); setSetup(null); start.reset(); on.reset(); off.reset(); }}>{t("ไม่ทำตอนนี้")}</button>;
  const password = <div className="mh-field"><label className="mh-label" htmlFor="ts-p">{t("รหัสผ่านปัจจุบัน")}</label><input className="mh-input" id="ts-p" name="password" type="password" autoComplete="current-password" required autoFocus /></div>;

  return (
    <section className="apanel" style={{ maxWidth: 440 }}>
      <div><h2>{t("การยืนยันสองขั้นตอน")}</h2><p className="sm ink-muted">{t("นอกจากรหัสผ่าน ต้องใส่รหัสจากแอปในโทรศัพท์ด้วย คนที่รู้รหัสผ่านอย่างเดียวจะเข้าไม่ได้")}</p></div>

      {codes ? (
        <>
          <div className="notice notice--warn" role="alert"><p>{t("เก็บรหัสสำรองนี้ไว้นอกโทรศัพท์ แต่ละรหัสใช้ได้ครั้งเดียว เมื่อปิดหน้านี้แล้วจะดูอีกไม่ได้")}</p></div>
          <ul className="recovery">{codes.map((c) => <li key={c} className="mh-code">{c}</li>)}</ul>
          <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => { void navigator.clipboard?.writeText(codes.join("\n")).then(() => setCopied(true)); }}>{copied ? t("คัดลอกแล้ว") : t("คัดลอกรหัสสำรอง")}</button>
          <label className="mh-row" style={{ gap: 8 }}><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} style={{ width: 20, height: 20, accentColor: "var(--leaf)" }} /> {t("เก็บรหัสสำรองไว้แล้ว")}</label>
          <button type="button" className="mh-btn mh-btn--primary" disabled={!saved} onClick={() => { setCodes(null); setSaved(false); setCopied(false); }}>{t("เสร็จแล้ว")}</button>
        </>
      ) : setup ? (
        <form className="col-stack" onSubmit={(e) => on.mutate(value(e, "code"))}>
          <p className="sm">{t("1. เปิดแอปยืนยันตัวตน เช่น Google Authenticator แล้วสแกน QR นี้")}</p>
          <div style={{ alignSelf: "center", padding: 12, background: "#fff" }}><QRCodeSVG value={setup.link} size={200} marginSize={2} role="img" aria-label={t("QR สำหรับแอปยืนยันตัวตน")} /></div>
          <details className="sm"><summary>{t("สแกนไม่ได้ พิมพ์รหัสนี้ในแอปแทน")}</summary><p className="mh-code" style={{ overflowWrap: "anywhere" }}>{setup.secret.match(/.{1,4}/g)?.join(" ")}</p></details>
          <CodeField id="ts-c" label={t("2. ใส่รหัส 6 หลักที่แอปแสดง")} recovery={false} />
          <ErrorNotice error={on.error} />
          <div className="mh-row" style={{ gap: 8 }}><BusyButton small busy={on.isPending}>{t("เปิดการยืนยันสองขั้นตอน")}</BusyButton>{cancel}</div>
        </form>
      ) : step === "password" ? (
        <form className="col-stack" onSubmit={(e) => start.mutate(value(e, "password"))}>
          {password}<ErrorNotice error={start.error} />
          <div className="mh-row" style={{ gap: 8 }}><BusyButton small busy={start.isPending}>{t("ถัดไป")}</BusyButton>{cancel}</div>
        </form>
      ) : step === "off" ? (
        <form className="col-stack" onSubmit={(e) => { const code = value(e, "code"); off.mutate({ password: String(new FormData(e.currentTarget).get("password")), code }); }}>
          {password}<CodeField id="ts-o" /><ErrorNotice error={off.error} />
          <div className="mh-row" style={{ gap: 8 }}><BusyButton small busy={off.isPending}>{t("ปิดการยืนยันสองขั้นตอน")}</BusyButton>{cancel}</div>
        </form>
      ) : user?.two_step ? (
        <>
          <p><span className="mh-status mh-status--done" data-glyph="●">{t("เปิดอยู่")}</span></p>
          <p className="sm ink-muted">{t("จะเปลี่ยนโทรศัพท์ ให้ปิดก่อนแล้วเปิดใหม่ด้วยเครื่องใหม่")}</p>
          <button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => setStep("off")}>{t("ปิดการยืนยันสองขั้นตอน")}</button>
        </>
      ) : <button type="button" className="mh-btn mh-btn--primary" onClick={() => setStep("password")}>{t("ตั้งค่าการยืนยันสองขั้นตอน")}</button>}
    </section>
  );
}
