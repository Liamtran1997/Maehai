"use client";
import { useEffect, useState } from "react";
import { useLang } from "../i18n/context";
import { ui } from "../i18n/ui";
import { api } from "../lib/client-api";

/** On every page while the shop runs with pretend banks, so nobody takes a test order for a real one. */
export function TestBanner() {
  const t = ui(useLang());
  const [on, setOn] = useState(false);
  useEffect(() => { void api.GET("/api/payments/mode").then((r) => setOn(!!r.data?.test_mode)).catch(() => undefined); }, []);
  return on ? <p className="test-banner" role="note">{t.testBanner}</p> : null;
}
