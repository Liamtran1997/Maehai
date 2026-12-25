"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type ComboOption = {
  value: string;
  label: string;
  /** Another name it can be found by, such as the Thai one on an English page. */
  also?: string;
};
type Props = {
  id: string;
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Shown when nothing matches what was typed. */
  none: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  required?: boolean;
};

const plain = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** A choice from a long list: type a part of the name, or open the list. Only what is on the list can be chosen. */
export function Combobox({ id, options, value, onChange, placeholder, none, disabled, invalid, describedBy, required }: Props) {
  const list = useId();
  const [typed, setTyped] = useState<string | null>(null);      // null = not typing: show what is chosen
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLUListElement>(null);
  const chosen = options.find((o) => o.value === value);
  const q = plain(typed ?? "");
  const starts = (o: ComboOption) => plain(o.label).startsWith(q) || plain(o.also ?? "").startsWith(q);
  const shown = !q ? options : options.filter((o) => plain(o.label).includes(q) || plain(o.also ?? "").includes(q)).sort((a, b) => +starts(b) - +starts(a));

  useEffect(() => { box.current?.children[at]?.scrollIntoView({ block: "nearest" }); }, [at, open]);

  const show = () => { if (disabled) return; setOpen(true); setAt(Math.max(0, options.findIndex((o) => o.value === value))); };
  const close = () => { setOpen(false); setTyped(null); };
  const pick = (o: ComboOption) => { close(); if (o.value !== value) onChange(o.value); };

  function type(text: string) {
    // The browser filling in a saved address writes the whole name at once.
    const exact = options.find((o) => plain(o.label) === plain(text) || plain(o.also ?? "") === plain(text));
    setTyped(text); setAt(0); setOpen(true);
    if (exact && exact.value !== value) onChange(exact.value);
  }
  function leave() {
    if (typed !== null && q && shown.length === 1) return pick(shown[0]!);       // only one thing it can be
    close();
  }
  function key(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return show();
      setAt((i) => Math.min(shown.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();                                        // choose, do not send the form
      if (shown[at]) pick(shown[at]);
    } else if (e.key === "Escape" && open) { e.preventDefault(); close(); }
  }
  return (
    <div className="combo">
      <input className="mh-input" id={id} name={id} type="text" role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={open} aria-controls={list}
        aria-activedescendant={open && shown[at] ? `${list}-${at}` : undefined} aria-invalid={invalid || undefined} aria-describedby={describedBy}
        value={typed ?? chosen?.label ?? ""} placeholder={placeholder} disabled={disabled} required={required}
        onFocus={(e) => { e.target.select(); show(); }} onClick={show} onChange={(e) => type(e.target.value)} onBlur={leave} onKeyDown={key} />
      <svg className="combo__ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      {open && (
        <ul className="combo__list" id={list} role="listbox" ref={box}>
          {shown.map((o, i) => (
            <li key={o.value} id={`${list}-${i}`} role="option" aria-selected={o.value === value} className={i === at ? "on" : undefined}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>{o.label}</li>
          ))}
          {shown.length === 0 && <li className="combo__none" role="presentation">{none}</li>}
        </ul>
      )}
    </div>
  );
}
