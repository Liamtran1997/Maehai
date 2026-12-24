import { useRef } from "react";
import { t } from "../i18n";

/** The transfer slip, small so the buttons next to it stay in view. A tap shows it at full size. */
export function SlipImage({ url }: { url: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="slip-thumb" aria-label={t("ดูสลิปขนาดใหญ่")} onClick={() => ref.current?.showModal()}><img src={url} alt={t("สลิปการโอน")} /></button>
      <dialog ref={ref} className="lightbox" aria-label={t("สลิปการโอน")} onClick={(e) => { if (!(e.target instanceof HTMLAnchorElement)) ref.current?.close(); }}>
        <div className="mh-row lightbox__bar"><a className="mh-btn mh-btn--secondary mh-btn--sm btn-link" href={url} target="_blank" rel="noreferrer">{t("เปิดในแท็บใหม่")}</a><button type="button" className="mh-btn mh-btn--secondary mh-btn--sm">{t("ปิด")}</button></div>
        <img src={url} alt={t("สลิปการโอน")} />
      </dialog>
    </>
  );
}
