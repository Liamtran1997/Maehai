"use client";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";

export function Stepper({ value, onChange, small = false }: { value: number; onChange: (n: number) => void; small?: boolean }) {
  const t = ui(useLang()).stepper;
  return (
    <div className={`stepper${small ? " stepper--sm" : ""}`}>
      <button type="button" aria-label={t.less} onClick={() => onChange(value - 1)}>
        <svg className={small ? "ic ic--sm" : "ic"} viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" /></svg>
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label={t.more} onClick={() => onChange(value + 1)}>
        <svg className={small ? "ic ic--sm" : "ic"} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12" /></svg>
      </button>
    </div>
  );
}
