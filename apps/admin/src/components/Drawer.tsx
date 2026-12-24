import { useEffect, useRef, type ReactNode } from "react";
import { t } from "../i18n";

/** A panel over the page, for editing one thing from a long list: it opens in view wherever the list is scrolled to.
 * <dialog> keeps the keyboard inside, closes with Esc and gives the focus back to the button that opened it. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";          // the page behind must not scroll along
    return () => { document.body.style.overflow = ""; };
  }, []);
  return (
    <dialog ref={ref} className="drawer" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div className="drawer__in">
        <div className="apanel-head drawer__head"><h2>{title}</h2><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm" onClick={() => ref.current?.close()}>{t("ปิด")}</button></div>
        {children}
      </div>
    </dialog>
  );
}
