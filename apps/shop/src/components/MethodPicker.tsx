"use client";
import { ShippingKind } from "@maehai/api-client";
import { useRef } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import type { MethodStock, ShippingMethod } from "../lib/client-api";
import type { CartLine } from "../lib/cart";

const KINDS = [ShippingKind.PICKUP, ShippingKind.CARRIER, ShippingKind.PARCEL];

/** First how (collect, bus or train, to the door), then where or with whom. A kind with one option needs no second question. */
export function MethodPicker({ methods, stock, lines, value, onChange, error }: {
  methods: ShippingMethod[];
  /** What each method is short of. Null while unknown: then nothing is claimed about stock. */
  stock: MethodStock | null;
  lines: CartLine[];
  value: string;
  onChange: (code: string) => void;
  error?: string;
}) {
  const t = ui(useLang()).checkout;
  const last = useRef<Record<string, string>>({});       // going back to a kind keeps what was chosen there
  const chosen = methods.find((m) => m.code === value);
  const inKind = methods.filter((m) => m.kind === chosen?.kind);
  const short = (code: string) => stock?.[code] ?? [];
  const pick = (code: string) => {
    const m = methods.find((x) => x.code === code);
    if (m) last.current[m.kind] = code;
    onChange(code);
  };
  const pickKind = (kind: string) => {
    const all = methods.filter((m) => m.kind === kind);
    const to = last.current[kind] ?? (all.find((m) => !short(m.code).length) ?? all[0])?.code;
    if (to) pick(to);
  };
  const shortText = (code: string) => short(code).map((s) => {
    const line = lines.find((l) => l.sku === s.sku);
    return t.leftOf(line ? `${line.productName} (${line.variantLabel})` : s.sku, s.left);
  }).join(", ");
  const pickup = chosen?.kind === ShippingKind.PICKUP;

  return (
    <fieldset className="panel" style={{ border: "1px solid var(--line)", margin: 0, minWidth: 0 }} aria-describedby={error ? "method-error" : undefined}>
      <legend className="bold" style={{ font: "600 18px/1.6 var(--font-sans)", padding: "0 4px" }}>{t.method}</legend>
      <div className="kinds">
        {KINDS.filter((k) => methods.some((m) => m.kind === k)).map((k) => (
          <label key={k} className={`kind${k === chosen?.kind ? " kind--on" : ""}`}>
            <input type="radio" name="kind" value={k} checked={k === chosen?.kind} onChange={() => pickKind(k)} />
            <span>{t.kinds[k]}</span>
          </label>
        ))}
      </div>
      {chosen && <p className="sm ink-muted">{chosen.fee_is_quoted ? t.feeLater : t.noFee}{inKind.length === 1 && chosen.description ? ` · ${chosen.description}` : ""}</p>}
      {error && <p id="method-error" className="sm" role="alert" style={{ color: "var(--danger)" }}>{error}</p>}
      {inKind.length > 1 && (
        <div className="kind-options" role="group" aria-label={pickup ? t.whichBranch : t.whichCarrier}>
          <p className="mh-label">{pickup ? t.whichBranch : t.whichCarrier}</p>
          {inKind.map((m) => (
            <label key={m.code} className={`deliv${m.code === value ? " deliv--on" : ""}`}>
              <input type="radio" name="method" value={m.code} checked={m.code === value} onChange={() => pick(m.code)} />
              <span style={{ minWidth: 0 }}>
                <span className="bold" style={{ display: "block" }}>{m.name}</span>
                {m.description && <span className="sm ink-muted" style={{ display: "block" }}>{m.description}</span>}
                {pickup && stock && (short(m.code).length
                  ? <span className="sm" style={{ color: "var(--danger)" }}>{t.short(shortText(m.code))}</span>
                  : <span className="sm" style={{ color: "var(--success)" }}>✓ {t.inStock}</span>)}
              </span>
            </label>
          ))}
        </div>
      )}
      {!pickup && short(value).length > 0 && !error && <p className="sm" style={{ color: "var(--danger)" }}>{t.short(shortText(value))}</p>}
    </fieldset>
  );
}
