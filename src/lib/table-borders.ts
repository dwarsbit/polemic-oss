/**
 * A table's lines as one of four styles: none; booktabs (top, below
 * the header, bottom, with \cmidrule under merged header cells);
 * \hline between every row; and every row and column. Setting a style
 * replaces the rule lines and vertical rules the grid knows and keeps
 * the rest (\addlinespace, comments, \endhead).
 */

import { t } from "@scholarkit/i18n";
import { buildCell, parseCell } from "@/lib/table-cells";
import { clone, layoutTable, type TableGrid } from "@/lib/table-grid";
import { footRule } from "@/lib/table-long";

export type BorderStyle = "none" | "booktabs" | "rows" | "all";

export const BORDER_STYLES: BorderStyle[] = ["none", "booktabs", "rows", "all"];

/** The Borders menu's name for a style. */
export function borderLabel(style: BorderStyle): string {
  switch (style) {
    case "none":
      return t("No lines");
    case "booktabs":
      return t("Top, below the header, bottom");
    case "rows":
      return t("Between every row");
    case "all":
      return t("Every row and column");
  }
}

/** Rule lines a style sets; anything else between rows stays. */
const LINE_RE = /^\\(hline|toprule|midrule|bottomrule|cline|cmidrule)\b/;

function lineName(rule: string): string | null {
  return LINE_RE.exec(rule)?.[1] ?? null;
}

/**
 * The rows that form the header: the place of an existing \midrule
 * when there is one, otherwise the leading rows with merged cells and
 * the row under them. 0 when the table has one row.
 */
export function headerRows(grid: TableGrid): number {
  if (grid.rows.length <= 1) return 0;
  if (grid.long !== null && grid.long.head > 0) return grid.long.head;
  for (let r = 1; r < grid.rows.length; r++) {
    if (grid.rules[r].some((rule) => lineName(rule) === "midrule")) return r;
  }
  let r = 0;
  while (
    r < grid.rows.length - 1 &&
    grid.rows[r].some((raw) => parseCell(raw).cols > 1)
  ) {
    r++;
  }
  return Math.min(r + 1, grid.rows.length - 1);
}

/** A line between rows: \hline, or \cline around a \multirow. */
function ruled(list: string[]): boolean {
  return list.includes("hline") || list.includes("cline");
}

/** The style a table's lines match, or null for any other mix. */
export function detectBorders(grid: TableGrid): BorderStyle | null {
  const lines = grid.rules.map((list) =>
    list.map(lineName).filter((name): name is string => name !== null),
  );
  const bars = grid.separators.map((sep) => sep.includes("|"));
  const last = lines.length - 1;
  if (bars.every((b) => !b)) {
    if (lines.every((list) => list.length === 0)) return "none";
    if (
      lines[0].includes("toprule") &&
      lines[last].includes("bottomrule") &&
      lines.every((list) => !list.includes("hline"))
    ) {
      return "booktabs";
    }
    if (lines.every(ruled)) return "rows";
    return null;
  }
  if (bars.every(Boolean) && lines.every(ruled)) return "all";
  return null;
}

/** A separator with or without a vertical rule. */
function withBar(sep: string, bar: boolean, first: boolean): string {
  const bare = sep.replace(/\|/g, "");
  if (!bar) return bare;
  return first ? `${bare}|` : `|${bare}`;
}

/** Give the table the lines of a style. */
export function setBorders(grid: TableGrid, style: BorderStyle): TableGrid {
  const next = clone(grid);
  const header = headerRows(grid);
  const all = style === "all";
  next.separators = next.separators.map((sep, i) => withBar(sep, all, i === 0));
  next.rules = next.rules.map((list) => list.filter((rule) => lineName(rule) === null));

  // Merged cells carry their own column spec: match its vertical rules.
  const layout = layoutTable(next);
  layout.cells.forEach((cells, r) => {
    for (const p of cells) {
      const cell = parseCell(next.rows[r][p.index]);
      if (cell.colSpec === null) continue;
      const letters = cell.colSpec.replace(/\|/g, "");
      const colSpec = all ? `${p.col === 0 ? "|" : ""}${letters}|` : letters;
      if (colSpec !== cell.colSpec)
        next.rows[r][p.index] = buildCell({ ...cell, colSpec });
    }
  });

  const rows = next.rows.length;
  if (style === "booktabs") {
    next.rules[0].unshift("\\toprule");
    // \cmidrule under merged cells in the header rows above the last.
    for (let r = 0; r + 1 < header; r++) {
      const cmid = layout.cells[r]
        .filter((p) => p.cols > 1 && p.content.trim() !== "")
        .map((p) => `\\cmidrule(lr){${p.col + 1}-${p.col + p.cols}}`);
      next.rules[r + 1].unshift(...cmid);
    }
    if (header > 0 && header < rows) next.rules[header].unshift("\\midrule");
    next.rules[rows].push("\\bottomrule");
  } else if (style === "rows" || all) {
    next.rules = next.rules.map((list, r) => [...rowLine(layout, r), ...list]);
  }
  if (next.long?.foot != null) {
    const rule = style === "booktabs" ? "\\midrule" : style === "none" ? "" : "\\hline";
    next.long.foot = footRule(next.long.foot, rule);
  }
  return next;
}

/** The line above row `r`: \hline, or \cline pieces around the
 *  columns a \multirow runs through. */
function rowLine(layout: ReturnType<typeof layoutTable>, r: number): string[] {
  const through = new Set<number>();
  if (r > 0 && r < layout.owner.length) {
    layout.owner[r].forEach((o, c) => {
      if (o !== undefined && o.row < r) through.add(c);
    });
  }
  if (through.size === 0) return ["\\hline"];
  const lines: string[] = [];
  let start = -1;
  for (let c = 0; c <= layout.width; c++) {
    const open = c < layout.width && !through.has(c);
    if (open && start === -1) start = c;
    if (!open && start !== -1) {
      lines.push(`\\cline{${start + 1}-${c}}`);
      start = -1;
    }
  }
  return lines;
}

/** Packages a table's LaTeX needs from what it uses. */
export function tablePackages(latex: string): string[] {
  const packages: string[] = [];
  const has = (re: RegExp) => re.test(latex);
  if (has(/\\(?:toprule|midrule|bottomrule|cmidrule)\b/)) packages.push("booktabs");
  if (has(/\\multirow\b/)) packages.push("multirow");
  if (has(/\\begin\{longtable\}/)) packages.push("longtable");
  if (has(/\\begin\{landscape\}/)) packages.push("pdflscape");
  // xltabular loads tabularx and longtable, and tabularx loads array.
  if (has(/\\begin\{xltabular\}/)) packages.push("xltabular");
  else if (has(/\\begin\{tabularx\}/)) packages.push("tabularx");
  else if (has(/\\arraybackslash\b/)) packages.push("array");
  if (has(/\\begin\{sidewaystable\*?\}/)) packages.push("rotating");
  if (has(/\\checkmark\b/)) packages.push("amssymb");
  return packages;
}
