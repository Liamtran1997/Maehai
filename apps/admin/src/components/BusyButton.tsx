import type { ButtonHTMLAttributes } from "react";
import { t } from "../i18n";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { busy: boolean; busyText?: string; look?: "primary" | "secondary"; small?: boolean };

/** A button that waits for the server: it cannot be pressed twice, and says so while it waits. Submits its form unless given a type. */
export function BusyButton({ busy, busyText = t("กำลังบันทึก…"), look = "primary", small, disabled, type = "submit", children, ...rest }: Props) {
  return (
    <button {...rest} type={type} className={`mh-btn mh-btn--${look}${small ? " mh-btn--sm" : ""}`} disabled={busy || disabled}>
      {busy ? busyText : children}
    </button>
  );
}
