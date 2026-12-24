import { useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import { t } from "../i18n";

let dirtyNow = false;

/** For what is not a page change: closing an editor, opening another row in it, signing out. */
export const confirmLeave = () => !dirtyNow || window.confirm(t("มีข้อมูลที่ยังไม่บันทึก ออกจากหน้านี้แล้วข้อมูลจะหาย ออกเลยไหม"));

/** Asks before typed data is lost: another page, the back button, a reload or closing the tab. One per page.
 * Returns leave(go) for moving on after a save, when nothing is lost although the form is still filled in. */
export function useUnsaved(dirty: boolean) {
  const free = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    dirtyNow = true;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", ask);
    return () => { dirtyNow = false; window.removeEventListener("beforeunload", ask); };
  }, [dirty]);
  const blocker = useBlocker(({ currentLocation: a, nextLocation: b }) => dirty && !free.current && (a.pathname !== b.pathname || a.search !== b.search));
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (confirmLeave()) blocker.proceed(); else blocker.reset();
  }, [blocker]);
  return (go: () => void) => { free.current = true; try { go(); } finally { free.current = false; } };
}
