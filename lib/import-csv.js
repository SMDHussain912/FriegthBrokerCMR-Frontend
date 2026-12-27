// Accept a header and data rows. A quoted field can contain commas or doubled quotes.
export function parseCsvText(text, target) {
  const rows = [];
  let row = [],
    value = "",
    quoted = false,
    closed = false;
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (input[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === "," || ch === "\n") {
      row.push(value.trim());
      value = "";
      closed = false;
      if (ch === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (ch === '"' && !value && !closed) quoted = true;
    else if (closed || ch === '"')
      throw new Error("Unexpected text next to a quote.");
    else value += ch;
  }
  if (quoted) throw new Error("A quoted field is missing its closing quote.");
  const header = rows.shift() || [];
  if (header.some((name) => !name) || new Set(header).size !== header.length)
    throw new Error("Every CSV column needs a unique name.");
  return rows.map((cells, i) => {
    if (cells.length !== header.length)
      throw new Error(`Check the column count in data row ${i + 1}.`);
    const data = Object.fromEntries(header.map((name, j) => [name, cells[j]]));
    if (target === "carriers") {
      const date = new Date(data.authorityGrantDate);
      if (!(data.legalName || data.name) || !data.dotNumber || !data.mcNumber)
        throw new Error(`Enter the carrier name, DOT and MC in data row ${i + 1}.`);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== data.authorityGrantDate)
        throw new Error(`Use a valid YYYY-MM-DD grant date in data row ${i + 1}.`);
    }
    return data;
  });
}
