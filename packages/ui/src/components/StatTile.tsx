export type Change = {
  text: string;
  direction: "up" | "down" | "same";
  /** Whether the change is welcome. More waste goes up and is bad. */
  tone: "good" | "bad" | "neutral";
};

const ARROW = { up: "▲", down: "▼", same: "" };

/** An arrow and an amount: never colour alone. */
export function Delta({ change }: { change: Change }) {
  return <span className={`mh-delta mh-delta--${change.tone}`}>{ARROW[change.direction]} {change.text}</span>;
}

export type StatTileProps = {
  label: string;
  value: string;
  change?: Change;
  /** What it was before, next to the change. */
  before?: string;
  /** What the number is made of. */
  note?: string;
};

export function StatTile({ label, value, change, before, note }: StatTileProps) {
  return (
    <div className="mh-tile">
      <span className="mh-tile__label">{label}</span>
      <span className="mh-tile__value">{value}</span>
      {(change || before) && <span className="mh-tile__was">{change && <Delta change={change} />} {before}</span>}
      {note && <span className="mh-tile__was">{note}</span>}
    </div>
  );
}
