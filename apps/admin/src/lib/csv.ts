/** A cell that a spreadsheet will show and not run: text starting with = + - @ would otherwise be taken for a formula. */
function cell(value: string | number): string {
  // The same mark keeps long numbers whole: a spreadsheet rounds anything over 15 digits.
  const text = typeof value === "string" && /^([=+\-@\t\r]|\d{12,}$)/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Saves rows as a file Excel opens with Thai intact (it needs the mark at the start to see UTF-8). */
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
