"use client";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { formatDateTime } from "@maehai/ui";
import { useEffect, useRef, useState } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";

const SIZE = 720;      // big enough for a bank app to read from the photo album
const MARGIN = 4;      // modules of white around the code, as the QR standard asks

/** Some privacy settings scramble what a page reads back from a canvas. A QR like that must never be shown.
 * Looks along one line through the corner square of the code: white margin first, then black, and hardly any grey. */
function readsBack(canvas: HTMLCanvasElement): boolean {
  const row = canvas.getContext("2d")?.getImageData(0, Math.floor(canvas.height / 8), Math.floor(canvas.width / 2), 1).data;
  if (!row) return false;
  let dark = 0, grey = 0;
  for (let i = 0; i < row.length; i += 4) {
    if (row[i]! < 30) dark += 1;
    else if (row[i]! < 225) grey += 1;                     // a few, on the edges of the squares
  }
  return row[0]! >= 225 && dark > 0 && grey * 4 < dark;
}

/** The picture that is saved: the code with the amount, the order and how long it is good for. The QR itself cannot expire, and
 * a customer who finds it in the album weeks later must not pay an account the shop has left. */
function card(qr: HTMLCanvasElement, lines: [string, string, string, string]): string {
  const c = document.createElement("canvas");
  c.width = 800; c.height = 1090;
  const g = c.getContext("2d")!;
  const font = getComputedStyle(document.body).fontFamily;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingEnabled = false;
  g.drawImage(qr, 40, 110, SIZE, SIZE);
  g.fillStyle = "#231e17"; g.textAlign = "center";
  g.font = `600 40px ${font}`; g.fillText(lines[0], 400, 80);
  g.font = `600 72px ${font}`; g.fillText(lines[1], 400, 920);
  g.font = `400 34px ${font}`; g.fillText(lines[2], 400, 985); g.fillText(lines[3], 400, 1040);
  return c.toDataURL("image/png");
}

function toFile(dataUrl: string, name: string): File {
  const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]!), (ch) => ch.charCodeAt(0));
  return new File([bytes], name, { type: "image/png" });
}

/** iPhones save a download to Files, where bank apps do not look; the share sheet has "Save Image". */
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/** The PromptPay code as a real picture: someone paying on the phone they ordered with cannot scan their own screen. */
export function PayQr({ payload, amount, number, holder, until }: {
  payload: string; amount: string; number: string;
  /** Whose account it is, as the bank app shows it, so the customer can see the money goes to the shop. */
  holder: string;
  until?: string | null;
}) {
  const lang = useLang();
  const t = ui(lang).pay;
  const ref = useRef<HTMLCanvasElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const qr = ref.current;
    setSrc(qr && readsBack(qr) ? qr.toDataURL("image/png") : null);
  }, [payload]);

  async function save() {
    const qr = ref.current;
    if (!qr) return;
    const name = `${number}-qr.png`;
    const url = card(qr, [holder || t.cardTitle, amount, number, until ? t.cardUntil(formatDateTime(until, lang)) : ""]);
    if (isIos()) {
      const files = [toFile(url, name)];
      if (navigator.canShare?.({ files })) {
        // Closing the share sheet is not an error, and a download on top of it would only confuse.
        return void navigator.share({ files }).catch(() => undefined);
      }
    }
    const a = document.createElement("a");
    a.href = url; a.download = name;
    a.click();
  }

  return (
    <>
      <div className="mh-pay__qr" style={{ width: 240, maxWidth: "100%", marginInline: "auto", border: "none", background: "#fff", padding: 0 }}>
        {src
          // eslint-disable-next-line @next/next/no-img-element -- made in the browser; a picture can be kept with a long press
          ? <img src={src} alt={t.qrLabel(amount)} width={240} height={240} style={{ width: "100%", height: "auto" }} />
          : <div role="img" aria-label={t.qrLabel(amount)}><QRCodeSVG value={payload} size={240} marginSize={MARGIN} /></div>}
        <QRCodeCanvas ref={ref} value={payload} size={SIZE} marginSize={MARGIN} style={{ display: "none" }} />
      </div>
      {payload.startsWith("http") && <a className="mh-btn mh-btn--accent btn-link" href={payload}>{t.openTestBank}</a>}
      {src && <button type="button" className="mh-btn mh-btn--primary" onClick={() => void save()}>{t.saveQr}</button>}
    </>
  );
}
