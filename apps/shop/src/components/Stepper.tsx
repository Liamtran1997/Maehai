"use client";
import { useState } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { MAX_QTY } from "../lib/cart";

/** − 3 +, where the number can also be typed: nobody presses + thirty times. It never goes below one; removing is its own button. */
export function Stepper({ value, onChange, max = MAX_QTY, name, small = false }: { value: number; onChange: (n: number) => void; max?: number; name: string; small?: boolean }) {
  const t = ui(useLang()).stepper;
  const [draft, setDraft] = useState<string | null>(null);       // what is being typed, which may be empty for a moment
  const icon = small ? "ic ic--sm" : "ic";
  const type = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 3);
    setDraft(digits);
    if (Number(digits) >= 1) onChange(Math.min(max, Number(digits)));
  };
  return (
    <div className={`stepper${small ? " stepper--sm" : ""}`} role="group" aria-label={name}>
      <button type="button" aria-label={t.less} disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <svg className={icon} viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" /></svg>
      </button>
      <input type="text" inputMode="numeric" autoComplete="off" aria-label={t.quantity} value={draft ?? value}
        onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} onBlur={() => setDraft(null)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <button type="button" aria-label={t.more} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <svg className={icon} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>
      </button>
    </div>
  );
}
