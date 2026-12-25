"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";
import type { Lang } from "../i18n";
import { useLang } from "../i18n/context";
import { api } from "./client-api";

export type CartLine = {
  sku: string;
  slug: string;
  productName: string;
  variantLabel: string;
  /** The price when it was added, brought up to date by refreshPrices(). The server prices the order itself. */
  unitPriceSatang: number;
  quantity: number;
  /** Product photo for the cart page. Older saved carts do not have one. */
  imageUrl?: string | null;
  /** Language of the two names above. Carts saved before English existed have none: they are Thai. */
  lang?: Lang;
};

/** A price that moved since the item was added, for telling the customer. */
export type PriceChange = { sku: string; name: string; from: number; to: number };
type State = { lines: CartLine[]; ready: boolean; changes: PriceChange[] };
type Action =
  | { type: "load"; lines: CartLine[] }
  | { type: "add"; line: CartLine }
  | { type: "setQty"; sku: string; quantity: number }
  | { type: "rename"; names: Record<string, { productName: string; variantLabel: string }>; lang: Lang }
  | { type: "reprice"; prices: Record<string, number> }
  | { type: "clear" };

const KEY = "maehai.cart.v1";
export const MAX_QTY = 99;

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "load":
      return { ...s, lines: a.lines, ready: true };
    case "add": {
      const found = s.lines.find((l) => l.sku === a.line.sku);
      const lines = found
        ? s.lines.map((l) => (l.sku === a.line.sku ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + a.line.quantity) } : l))
        : [...s.lines, { ...a.line, quantity: Math.min(MAX_QTY, a.line.quantity) }];
      return { ...s, lines };
    }
    case "setQty":
      return { ...s, lines: s.lines.flatMap((l) => (l.sku !== a.sku ? [l] : a.quantity <= 0 ? [] : [{ ...l, quantity: Math.min(MAX_QTY, a.quantity) }])) };
    case "rename":
      return { ...s, lines: s.lines.map((l) => (a.names[l.sku] ? { ...l, ...a.names[l.sku], lang: a.lang } : l)) };
    case "reprice": {
      const moved = s.lines.filter((l) => a.prices[l.sku] !== undefined && a.prices[l.sku] !== l.unitPriceSatang);
      if (!moved.length) return s;
      const news = moved.map((l) => ({ sku: l.sku, name: `${l.productName} (${l.variantLabel})`, from: l.unitPriceSatang, to: a.prices[l.sku]! }));
      return { ...s, lines: s.lines.map((l) => ({ ...l, unitPriceSatang: a.prices[l.sku] ?? l.unitPriceSatang })),
        changes: [...s.changes.filter((c) => !news.some((n) => n.sku === c.sku)), ...news] };
    }
    case "clear":
      return { ...s, lines: [], changes: [] };
  }
}

type CartCtx = {
  lines: CartLine[];
  ready: boolean;
  count: number;
  subtotalSatang: number;
  add: (line: CartLine) => void;
  setQty: (sku: string, quantity: number) => void;
  clear: () => void;
  /** Prices that moved while the items were in the cart. Empty until refreshPrices() finds one. */
  changes: PriceChange[];
  refreshPrices: () => Promise<void>;
};

const Ctx = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { lines: [], ready: false, changes: [] });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
      dispatch({ type: "load", lines: Array.isArray(parsed) ? parsed : [] });
    } catch {
      dispatch({ type: "load", lines: [] });
    }
  }, []);

  useEffect(() => {
    if (!state.ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state.lines));
    } catch {
      /* private mode: cart lives in memory only */
    }
  }, [state]);

  // The names were saved in the language the customer had when adding. After switching, ask for them in the new one.
  const lang = useLang();
  const stale = state.lines.filter((l) => (l.lang ?? "th") !== lang).map((l) => l.slug).sort().join(",");
  useEffect(() => {
    if (!stale) return;
    let gone = false;
    for (const slug of new Set(stale.split(","))) {
      api.GET("/api/catalog/products/{slug}", { params: { path: { slug } } }).then(({ data }) => {
        if (!data || gone) return;             // no longer sold, or already switched again: keep the names we have
        dispatch({ type: "rename", lang, names: Object.fromEntries(data.variants.map((v) => [v.sku, { productName: data.name, variantLabel: v.label }])) });
      }).catch(() => {});
    }
    return () => { gone = true; };
  }, [stale, lang]);

  const slugs = [...new Set(state.lines.map((l) => l.slug))].sort().join(",");
  const refreshPrices = useCallback(async () => {
    if (!slugs) return;
    const found = await Promise.all(slugs.split(",").map((slug) => api.GET("/api/catalog/products/{slug}", { params: { path: { slug } } }).catch(() => null)));
    // An item that could not be loaded keeps its price: the server checks the total again when the order is placed.
    dispatch({ type: "reprice", prices: Object.fromEntries(found.flatMap((r) => r?.data?.variants ?? []).map((v) => [v.sku, v.price_satang])) });
  }, [slugs]);

  const value = useMemo<CartCtx>(
    () => ({
      lines: state.lines,
      ready: state.ready,
      count: state.lines.reduce((n, l) => n + l.quantity, 0),
      subtotalSatang: state.lines.reduce((n, l) => n + l.quantity * l.unitPriceSatang, 0),
      add: (line) => dispatch({ type: "add", line }),
      setQty: (sku, quantity) => dispatch({ type: "setQty", sku, quantity }),
      clear: () => dispatch({ type: "clear" }),
      changes: state.changes,
      refreshPrices,
    }),
    [state, refreshPrices],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
