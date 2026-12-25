"use client";
import { useState, type FormEvent } from "react";
import { RecentOrders } from "../../../components/RecentOrders";
import { ShopHeader } from "../../../components/ShopHeader";
import { api, errorText } from "../../../lib/client-api";
import { rememberOrder } from "../../../lib/orders";
import { to } from "../../../i18n";
import { useLang } from "../../../i18n/context";
import { ui } from "../../../i18n/ui";

export default function TrackPage() {
  const lang = useLang();
  const u = ui(lang);
  const t = u.trackPage;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    const res = await api.POST("/api/orders/lookup", { body: { number: String(f.get("number")), phone: String(f.get("phone")) } }).catch(() => null);
    setBusy(false);
    if (res?.data) { rememberOrder(res.data); window.location.href = to(lang, `/orders/${res.data.number}?t=${encodeURIComponent(res.data.token)}`); }
    else setError(res ? errorText(res.error) : u.netError);
  }

  return (
    <>
      <ShopHeader lang={lang} />
      <RecentOrders />
      <form className="sec sec--tight sec--narrow" style={{ paddingTop: 24 }} onSubmit={onSubmit}>
        <div className="track-head">
          <span className="track-ic" aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17" r="1.5" /><circle cx="17" cy="17" r="1.5" /></svg></span>
          <div>
            <h1 style={{ font: "500 32px/1.4 var(--font-display)" }}>{u.trackOrder}</h1>
            <p className="ink-muted">{t.intro}</p>
          </div>
        </div>
        <div className="panel" style={{ gap: 16 }}>
          <div className="mh-field"><label className="mh-label" htmlFor="number">{t.number}</label><input className="mh-input" id="number" name="number" required placeholder="MH-2569-001284" autoCapitalize="characters" /></div>
          <div className="mh-field"><label className="mh-label" htmlFor="phone">{t.phone}</label><input className="mh-input" id="phone" name="phone" required inputMode="tel" placeholder="081-234-5678" /></div>
          {error && <div className="notice notice--warn" role="alert"><p>{error}</p></div>}
          <button className="mh-btn mh-btn--primary btn-block" type="submit" disabled={busy}>{busy ? t.searching : t.search}</button>
        </div>
        <p className="sm ink-muted" style={{ textAlign: "center" }}>{t.help}</p>
      </form>
    </>
  );
}
