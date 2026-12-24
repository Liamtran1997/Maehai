import { useSyncExternalStore } from "react";
import { current, subscribe } from "../lib/toast";

export function Toasts() {
  const list = useSyncExternalStore(subscribe, current);
  return <div className="toasts" role="status" aria-live="polite">{list.map((x) => <p key={x.id} className="toast">✓ {x.text}</p>)}</div>;
}
