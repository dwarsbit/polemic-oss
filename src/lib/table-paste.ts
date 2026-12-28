/**
 * Tables on the clipboard (from Excel, Numbers, Google Sheets, Word, a
 * web page, Markdown or CSV) and the table float they become. The
 * clipboard's HTML wins, because it has the merged cells and the
 * formatting; its text is the fallback.
 */

import { csvTable, parseCsv } from "@/lib/csv";
import { escapeCell, escapeLatex } from "@/lib/latex-text";
import { tablePackages } from "@/lib/table-borders";
import { writeColumn } from "@/lib/table-columns";
import { addCaption, fitToPageWidth, tableIn } from "@/lib/table-float";
import { layoutTable, serializeTable, type TableGrid } from "@/lib/table-grid";
import { readHtmlTable } from "@/lib/table-html";
import { cellsFromCsv, readMarkdownTable } from "@/lib/table-text";
import { looksTooWide } from "@/lib/table-width";

/** The two clipboard flavors a paste reads. */
export interface ClipboardText {
  html: string;
  text: string;
}

/** Cells copied out of a table here: LaTeX, so nothing in them is
 *  escaped when they are pasted into another one. */
export const LATEX_CELLS = "application/x-polemic-cells";

/** A table that was pasted, ready to go into a document. */
export interface TablePaste {
  rows: number;
  columns: number;
  /** The table float, as wide as the page when its text needs that. */
  latex: string;
  packages: string[];
  /** The same without merged cells, bold and the like; null when that
   *  makes no difference. */
  plainLatex: string | null;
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

/** Plain cells as a table float: the first row as the header, booktabs
 *  lines, numbers right-aligned, an empty caption on top. */
export function tableFromCells(cells: string[][]): string {
  return addCaption(
    csvTable(
      { delimiter: "\t", rows: cells },
      { header: cells.length > 1, caption: "", label: "" },
    ),
  );
}

/** The float with another table and caption in it. */
function withTable(src: string, grid: TableGrid, caption: string): string {
  const table = tableIn(src)!;
  return (
    src.slice(0, table.from) +
    serializeTable(grid) +
    src.slice(table.to)
  ).replace("\\caption{}", () => `\\caption{${escapeLatex(caption)}}`);
}

/** Text that doesn't fit on one line wraps from the start. */
function fitted(src: string, twoColumns: boolean): string {
  const table = tableIn(src);
  return table !== null && looksTooWide(table.grid, twoColumns)
    ? fitToPageWidth(src, twoColumns)
    : src;
}

/** The table a paste holds, or null when it is not one. */
export function pastedTable(
  clipboard: ClipboardText,
  twoColumns: boolean,
): TablePaste | null {
  const html = readHtmlTable(clipboard.html);
  const markdown = html === null ? readMarkdownTable(clipboard.text) : null;
  const cells =
    html?.cells ??
    markdown?.cells ??
    cellsFromText(clipboard.text) ??
    cellsFromCsv(clipboard.text);
  if (cells === null) return null;

  const plain = tableFromCells(cells);
  let rich = plain;
  if (html !== null) rich = withTable(plain, html.grid, html.caption);
  if (markdown !== null) {
    const { grid } = tableIn(plain)!;
    const columns = grid.columns.map((column, c) => {
      const align = markdown.aligns[c] ?? column.align ?? "l";
      return { raw: writeColumn(align, { kind: "text" }), align };
    });
    rich = withTable(plain, { ...grid, columns, rows: markdown.latex }, "");
  }
  const latex = fitted(rich, twoColumns);
  const unformatted =
    html === null ? plain : withTable(plain, tableIn(plain)!.grid, html.caption);
  return {
    rows: cells.length,
    columns: cells[0].length,
    latex,
    packages: tablePackages(latex),
    plainLatex: rich === unformatted ? null : fitted(unformatted, twoColumns),
  };
}

/** The cells to put into a table that is open, as LaTeX: formatted when
 *  the clipboard has that, merged cells spread out. null for text that
 *  belongs in one cell. */
export function pastedCells(
  clipboard: ClipboardText,
  latexCells: string,
): string[][] | null {
  if (latexCells !== "") return latexCells.split("\n").map((line) => line.split("\t"));
  const html = readHtmlTable(clipboard.html);
  if (html !== null) {
    const { owner, width } = layoutTable(html.grid);
    return owner.map((row, r) =>
      Array.from({ length: width }, (_, c) => {
        const cell = row[c];
        return cell !== undefined && cell.row === r && cell.col === c
          ? cell.content
          : "";
      }),
    );
  }
  const text = clipboard.text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  const markdown = readMarkdownTable(text);
  if (markdown !== null) return markdown.latex;
  if (!/[\t\n]/.test(text)) return null;
  return text.split("\n").map((line) => line.split("\t").map(escapeCell));
}

/** The cells on a paste event's clipboard. */
export function cellsOnClipboard(data: DataTransfer): string[][] | null {
  const clipboard = {
    html: data.getData("text/html"),
    text: data.getData("text/plain"),
  };
  return pastedCells(clipboard, data.getData(LATEX_CELLS));
}
