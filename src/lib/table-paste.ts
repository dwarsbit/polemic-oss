/**
 * Cells pasted from a spreadsheet (Excel, Numbers, Google Sheets, a
 * Word or web table) and the table float they become. The clipboard's
 * HTML table wins; tab-separated text is the fallback.
 */

import { csvTable, parseCsv } from "@/lib/csv";
import { addCaption } from "@/lib/table-float";

/** The two clipboard flavors a paste reads. */
export interface ClipboardText {
  html: string;
  text: string;
}

/** A cell's text: line breaks and paragraphs as spaces, runs of white
 *  space as one. */
function cellText(cell: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = (node as Element).tagName.toLowerCase();
    if (tag === "style" || tag === "script") return;
    if (tag === "br") parts.push(" ");
    for (const child of Array.from(node.childNodes)) walk(child);
    if (tag === "p" || tag === "div" || tag === "li") parts.push(" ");
  };
  walk(cell);
  return parts.join("").replace(/\s+/g, " ").trim();
}

/** The first HTML table's cells, merged cells spread out as empty
 *  ones; null without a table of at least two cells. */
export function cellsFromHtml(html: string): string[][] | null {
  if (!/<table[\s>]/i.test(html)) return null;
  // ProseMirror's own copy: the editor pastes its nodes itself.
  if (html.includes("data-pm-slice")) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const table = doc.querySelector("table");
  if (table === null) return null;
  const rows: string[][] = [];
  // Cells a rowspan above already holds: "row,col".
  const taken = new Set<string>();
  const trs = Array.from(table.querySelectorAll("tr")).filter(
    (tr) => tr.closest("table") === table,
  );
  trs.forEach((tr, r) => {
    const row: string[] = rows[r] ?? [];
    rows[r] = row;
    let c = 0;
    for (const cell of Array.from(tr.children)) {
      const tag = cell.tagName.toLowerCase();
      if (tag !== "td" && tag !== "th") continue;
      while (taken.has(`${r},${c}`)) c++;
      const cols = Math.max(1, Number(cell.getAttribute("colspan")) || 1);
      const down = Math.max(1, Number(cell.getAttribute("rowspan")) || 1);
      for (let dr = 0; dr < down; dr++) {
        for (let dc = 0; dc < cols; dc++) {
          if (dr === 0 && dc === 0) continue;
          taken.add(`${r + dr},${c + dc}`);
        }
      }
      row[c] = cellText(cell);
      c += cols;
    }
  });
  const width = Math.max(
    0,
    ...rows.map((row) => row.length),
    ...Array.from(taken).map((key) => Number(key.split(",")[1]) + 1),
  );
  const filled = rows.map((row) =>
    Array.from({ length: width }, (_, c) => row[c] ?? ""),
  );
  const kept = filled.filter((row) => row.some((cell) => cell.length > 0));
  if (kept.length === 0 || kept.length * width < 2) return null;
  return kept;
}

/** Tab-separated text with at least two rows of the same number of
 *  columns (two or more); null for anything else. */
export function cellsFromText(text: string): string[][] | null {
  if (!text.includes("\t")) return null;
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => line.trim().length > 0);
  if (lines.length < 2) return null;
  const data = parseCsv(text, "\t");
  const width = data.rows[0]?.length ?? 0;
  if (width < 2 || data.rows.length < 2) return null;
  // Every row as wide as the first: a spreadsheet's rectangle, not
  // code indented with tabs.
  const raw = text
    .replace(/\r\n?/g, "\n")
    .replace(/"(?:[^"]|"")*"/g, "")
    .split("\n")
    .filter((line) => line.trim().length > 0);
  if (!raw.every((line) => line.split("\t").length === width)) return null;
  return data.rows;
}

/** The cells a paste holds, or null when it is not a table. */
export function pastedCells(clipboard: ClipboardText): string[][] | null {
  return cellsFromHtml(clipboard.html) ?? cellsFromText(clipboard.text);
}

/** The cells as a table float: the first row as the header, booktabs
 *  lines, numbers right-aligned, an empty caption on top. */
export function tableFromCells(cells: string[][]): string {
  return addCaption(
    csvTable(
      { delimiter: "\t", rows: cells },
      { header: cells.length > 1, caption: "", label: "" },
    ),
  );
}
