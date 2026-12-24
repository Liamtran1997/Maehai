import { useState } from "react";
import { t } from "../i18n";
import { ApiError } from "../lib/api";

/** Signing in may need a second step: the form asks for the code only after the password was right. */
export function useCodeStep() {
  const [needed, setNeeded] = useState(false);
  /** What to show for a refused sign-in. Null when the answer is simply "now the code". */
  const refused = (e: unknown): unknown => {
    const code = e instanceof ApiError ? e.code : "";
    if (code === "TWO_STEP_REQUIRED") { setNeeded(true); return null; }
    if (code === "WRONG_LOGIN") setNeeded(false);
    return e;
  };
  return { needed, refused };
}

export function CodeField({ id, label = t("รหัสจากแอป"), recovery = true }: { id: string; label?: string; recovery?: boolean }) {
  return (
    <div className="mh-field"><label className="mh-label" htmlFor={id}>{label}</label>
      <input className="mh-input num" id={id} name="code" autoComplete="one-time-code" inputMode={recovery ? "text" : "numeric"} autoCapitalize="none" required autoFocus maxLength={20} />
      {recovery && <span className="mh-help">{t("รหัส 6 หลักจากแอปยืนยันตัวตน หรือรหัสสำรองถ้าไม่มีโทรศัพท์")}</span>}</div>
  );
}
