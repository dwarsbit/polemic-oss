/**
 * How wide a table and its columns are: as wide as its text
 * (`tabular`), or as wide as the page's text (`tabularx`), where the
 * columns with long text wrap and share what the others leave. A
 * column you set by hand takes a share of the text width.
 */

import { buildCell, parseCell } from "@/lib/table-cells";
import {
  readColumn,
  writeColumn,
  type Align,
  type ColumnWidth,
} from "@/lib/table-columns";
import { clone, layoutTable, type TableGrid } from "@/lib/table-grid";
import type { LongTable } from "@/lib/table-long";

/** The smallest and largest share a column can take. */
export const MIN_SHARE = 0.05;
export const MAX_SHARE = 0.95;

/** Letters that fit on a line of a page set in one column, and of a
 *  column of a page set in two. An estimate: fonts and margins differ. */
const PAGE_LETTERS = 78;
const COLUMN_LETTERS = 40;
/** The space LaTeX leaves around a column, in letters. */
const GAP = 2;
/** Text longer than this wraps when the table has to fit. */
const LONG = 24;

/** The environment's width argument: `\linewidth` in
 *  `\begin{tabularx}{\linewidth}`; null without one. */
function widthArgument(grid: TableGrid): string | null {
  return (
    /\{((?:[^{}]|\{[^{}]*\})*)\}(?:\s*\[[^\]]*\])?\s*$/.exec(
      grid.head.replace(/^\\begin\{[^}]*\}/, ""),
    )?.[1] ?? null
  );
}

/** Whether the table is as wide as the page's text. */
export function isPageWide(grid: TableGrid): boolean {
  const width = widthArgument(grid);
  return (
    width !== null && /^\s*\\(?:linewidth|textwidth|columnwidth|hsize)\s*$/.test(width)
  );
}

/** Whether no column has a width of its own and neither has the table. */
export function isTextWide(grid: TableGrid): boolean {
  return (
    widthArgument(grid) === null &&
    grid.columns.every((column) => {
      const { width } = readColumn(column.raw);
      return width?.kind !== "share" && width?.kind !== "rest";
    })
  );
}

export function columnWidth(grid: TableGrid, col: number): ColumnWidth {
  const column = grid.columns[col];
  return (column && readColumn(column.raw).width) ?? { kind: "text" };
}

/** The same table in the environment for its width, its [t] kept. */
function inEnvironment(grid: TableGrid, pageWide: boolean): TableGrid {
  const position = /\[[^\]]*\]/.exec(grid.head)?.[0] ?? "";
  const next = clone(grid);
  if (grid.long !== null) {
    next.env = pageWide ? "xltabular" : "longtable";
    next.head = `\\begin{${next.env}}${position}${pageWide ? "{\\linewidth}" : ""}`;
  } else {
    next.env = pageWide ? "tabularx" : "tabular";
    next.head = `\\begin{${next.env}}${pageWide ? "{\\linewidth}" : ""}${position}`;
  }
  return next;
}

/** The table as one that runs over pages, or as one that doesn't. */
export function withLong(grid: TableGrid, long: LongTable | null): TableGrid {
  // [t] and [c] mean something else in the other kind.
  const head = grid.head.replace(/\[[^\]]*\]/, "");
  return inEnvironment({ ...grid, head, long }, isPageWide(grid));
}

/** Letters a cell shows: commands count for what they print, more or less. */
export function visibleLength(latex: string): number {
  return latex
    .replace(/\\(?:[a-zA-Z]+\*?|.)\s*/g, (command) =>
      /^\\[a-zA-Z]/.test(command) ? "" : "x",
    )
    .replace(/[{}$]/g, "").length;
}

/** The longest text of each column, merged cells left out. */
function textLengths(grid: TableGrid): number[] {
  const longest = grid.columns.map(() => 0);
  for (const row of layoutTable(grid).cells) {
    for (const cell of row) {
      if (cell.covered || cell.cols > 1 || cell.col >= longest.length) continue;
      longest[cell.col] = Math.max(longest[cell.col], visibleLength(cell.content));
    }
  }
  return longest;
}

/** Letters the table takes when nothing wraps. */
export function estimatedLetters(grid: TableGrid): number {
  return textLengths(grid).reduce((sum, length) => sum + length + GAP, 0);
}

/** Whether the table is likely too wide for the text without wrapping. */
export function looksTooWide(grid: TableGrid, twoColumns = false): boolean {
  return estimatedLetters(grid) > (twoColumns ? COLUMN_LETTERS : PAGE_LETTERS);
}

/** Merged rows follow their column: `=` wraps at its width, `*` doesn't. */
function followMultirows(grid: TableGrid) {
  for (const row of layoutTable(grid).cells) {
    for (const placed of row) {
      const cell = parseCell(grid.rows[placed.row][placed.index]);
      if (cell.rows <= 1 || cell.cols > 1) continue;
      const width = columnWidth(grid, placed.col).kind === "text" ? "*" : "=";
      const parts = cell.multirow ?? { before: "", between: "", width: "*", after: "" };
      if (parts.width !== "*" && parts.width !== "=") continue;
      if (parts.width === width) continue;
      grid.rows[placed.row][placed.index] = buildCell({
        ...cell,
        multirow: { ...parts, width },
      });
    }
  }
}

function setWidth(grid: TableGrid, col: number, width: ColumnWidth) {
  const column = grid.columns[col];
  const align: Align = column.align ?? readColumn(column.raw).align ?? "l";
  grid.columns[col] = { raw: writeColumn(align, width), align };
}

const kindOf = (grid: TableGrid, col: number) => columnWidth(grid, col).kind;

/** The column that can best take the space others leave: the one with
 *  the longest text, text before numbers. */
function bestToShare(grid: TableGrid, except: number | null): number | null {
  const lengths = textLengths(grid);
  let best: number | null = null;
  const score = (c: number) => lengths[c] + (grid.columns[c].align === "r" ? 0 : 1000);
  grid.columns.forEach((_, c) => {
    if (c === except) return;
    if (best === null || score(c) > score(best)) best = c;
  });
  return best;
}

/**
 * A table as wide as the page needs a column that takes what is left.
 * When the last one is gone (deleted, or given a width), another takes
 * over, never `except`; without one, the table is as wide as its text.
 */
export function settleWidths(grid: TableGrid, except: number | null = null): TableGrid {
  if (!isPageWide(grid) || grid.env === "tabular*") return grid;
  if (grid.columns.some((_, c) => kindOf(grid, c) === "rest")) return grid;
  const next = clone(grid);
  const col = bestToShare(next, except);
  if (col === null) return inEnvironment(next, false);
  setWidth(next, col, { kind: "rest" });
  followMultirows(next);
  return next;
}

/** Give a column a share of the text width. */
export function setColumnShare(grid: TableGrid, col: number, share: number): TableGrid {
  if (grid.columns[col] === undefined) return grid;
  const next = clone(grid);
  setWidth(next, col, {
    kind: "share",
    share: Math.min(MAX_SHARE, Math.max(MIN_SHARE, share)),
  });
  followMultirows(next);
  return settleWidths(next, col);
}

/** Make a column as wide as its text again. In a table as wide as the
 *  page, one with long text takes what the others leave instead. */
export function clearColumnWidth(grid: TableGrid, col: number): TableGrid {
  if (grid.columns[col] === undefined) return grid;
  const long =
    isPageWide(grid) &&
    grid.columns[col].align !== "r" &&
    textLengths(grid)[col] > LONG;
  const kind = long ? "rest" : "text";
  if (kindOf(grid, col) === kind) return grid;
  const next = clone(grid);
  setWidth(next, col, { kind });
  followMultirows(next);
  return settleWidths(next, col);
}

/** The table and its columns as wide as their text. Lengths someone
 *  wrote (`p{3cm}`) stay. */
export function fitToText(grid: TableGrid): TableGrid {
  const next = inEnvironment(grid, false);
  next.columns.forEach((_, c) => {
    const kind = kindOf(next, c);
    if (kind === "rest" || kind === "share") setWidth(next, c, { kind: "text" });
  });
  followMultirows(next);
  return next;
}

/**
 * The table as wide as the page's text: columns with long text wrap and
 * share the space, short ones and numbers keep their own width. Columns
 * that have a width already keep it.
 */
export function fitToPage(grid: TableGrid, twoColumns = false): TableGrid {
  if (grid.env === "array") return grid;
  const next = inEnvironment(grid, true);
  const lengths = textLengths(next);
  const room = twoColumns ? COLUMN_LETTERS : PAGE_LETTERS;
  const plain = (c: number) => kindOf(next, c) === "text";
  const share = (c: number) => setWidth(next, c, { kind: "rest" });
  next.columns.forEach((column, c) => {
    if (plain(c) && lengths[c] > LONG && column.align !== "r") share(c);
  });
  // Many columns of middling text: the longest wrap until the rest fit.
  for (;;) {
    const taken = next.columns.reduce((sum, _, c) => {
      const width = columnWidth(next, c);
      if (width.kind === "share") return sum + width.share * room + GAP;
      return sum + (width.kind === "text" ? lengths[c] : LONG / 2) + GAP;
    }, 0);
    if (taken <= room) break;
    let widest: number | null = null;
    next.columns.forEach((_, c) => {
      if (
        plain(c) &&
        lengths[c] > LONG / 2 &&
        lengths[c] > (lengths[widest ?? -1] ?? 0)
      )
        widest = c;
    });
    if (widest === null) break;
    share(widest);
  }
  followMultirows(next);
  return settleWidths(next);
}
