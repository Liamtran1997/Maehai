"use client";
import { formatTHB } from "@maehai/ui";
import { useEffect } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { useCart } from "../lib/cart";

/** Brings the cart's prices up to date when the page opens, and says so when one moved since it was added. */
export function PriceChanges() {
  const { ready, changes, refreshPrices } = useCart();
  const t = ui(useLang()).cartPage;
  useEffect(() => { if (ready) void refreshPrices(); }, [ready, refreshPrices]);
  const baht = (satang: number) => formatTHB(satang, { hideZeroSatang: true });
  return (
    <div aria-live="polite">
      {changes.length > 0 && (
        <div className="notice notice--warn">
          <p><b>{t.priceChanged}</b>{changes.map((c) => <span key={c.sku} style={{ display: "block" }}>{c.name}: <s>{baht(c.from)}</s> → <b>{baht(c.to)}</b></span>)}</p>
        </div>
      )}
    </div>
  );
}
