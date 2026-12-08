export type CsvColumn = { key: string; label: string };

/** Excel এ বাংলা ঠিকভাবে খুলতে UTF-8 BOM; `= + - @` দিয়ে শুরু হওয়া ঘরের আগে ' বসে (CSV formula injection রোধ)। */
export function toCsv(columns: CsvColumn[], rows: Record<string, unknown>[]) {
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? "" : value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
    if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `\uFEFF${[columns.map((c) => cell(c.label)).join(","), ...rows.map((r) => columns.map((c) => cell(r[c.key])).join(","))].join("\r\n")}\r\n`;
}
