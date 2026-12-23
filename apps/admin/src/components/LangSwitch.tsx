import { lang, switchLang } from "../i18n";

/** TH | EN. The choice is kept in this browser. The page reloads, so save a form before switching. */
export function LangSwitch() {
  return (
    <div className="langsw" role="group" aria-label="ภาษา / Language">
      <button type="button" lang="th" title="ภาษาไทย" aria-pressed={lang === "th"} onClick={() => switchLang("th")}>TH</button>
      <button type="button" lang="en" title="English" aria-pressed={lang === "en"} onClick={() => switchLang("en")}>EN</button>
    </div>
  );
}
