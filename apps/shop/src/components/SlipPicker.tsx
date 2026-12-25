"use client";
import { useEffect, useState } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";

const MAX_BYTES = 5 * 1024 * 1024;        // the API refuses more; saying so here saves the upload

/** Chooses the picture of the slip and shows it, so the customer sees that it is the right one before sending. */
export function SlipPicker({ file, onPick, onError }: { file: File | null; onPick: (f: File | null) => void; onError: (text: string | null) => void }) {
  const t = ui(useLang()).pay;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  function pick(f: File | undefined) {
    if (!f) return;                       // the chooser was closed: keep what was there
    if (f.size > MAX_BYTES) { onPick(null); return onError(t.tooBig); }
    onError(null); onPick(f);
  }
  return (
    <div className="mh-field" style={{ textAlign: "left" }}>
      <span className="mh-label" id="slip-label">{t.attach}</span>
      {url && <img className="slip-preview" src={url} alt={t.preview} />}
      <label className="mh-btn mh-btn--secondary filebtn">
        <svg className="ic ic--sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4" /></svg>
        {file ? t.changeSlip : t.pickSlip}
        <input id="slip" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="slip-label slip-help" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <span className="mh-help" id="slip-help">{file ? file.name : t.files}</span>
    </div>
  );
}
