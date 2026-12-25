import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { current, dismiss, subscribe } from "../lib/toast";

export function Toasts() {
  const list = useSyncExternalStore(subscribe, current);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((x) => x.to
        ? <Link key={x.id} className="toast toast--news" to={x.to} onClick={() => dismiss(x.id)}>{x.text} <span aria-hidden="true">›</span></Link>
        : <p key={x.id} className="toast">✓ {x.text}</p>)}
    </div>
  );
}
