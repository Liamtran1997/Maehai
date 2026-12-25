"use client";
import { useEffect } from "react";

/** Starts public/sw.js, which answers with a clear page when there is no connection.
 * Not while developing: it would stay behind on localhost and answer for whatever runs on that port next. */
export function OfflinePage() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}
