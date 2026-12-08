/**
 * A `tabular` environment as an editable grid: the column spec as
 * columns (with the separators between them), rows of raw LaTeX
 * cells, and the rules (\hline, \toprule, …) kept where they stood.
 * Parse a table, change cells, rows or columns, and write it back
 * with aligned `&`s; everything the grid does not model (options,
 * rules, row-end spacing like `\\[2pt]`) survives verbatim.
 */

import { buildCell, group, parseCell, withContent } from "@/lib/table-cells";

/** Environments the grid edits; tabular* and tabularx take a width. */
const ENVS = ["tabular", "tabular*", "tabularx", "array"];

export type Align = "l" | "c" | "r";

export interface TableColumn {
  /** The column's spec text, e.g. "l", "p{3cm}", ">{\bfseries}c". */
  raw: string;
  /** The alignment when the column is plain l, c or r; null otherwise. */
  align: Align | null;
}

export interface TableGrid {
  /** `\begin{tabular}[t]` or `\begin{tabularx}{\linewidth}`: all of
   *  the opening before the column spec. */
  head: string;
  env: string;
  columns: TableColumn[];
  /** Spec text around the columns: before the first, between each
   *  pair, after the last (`|`, `@{}`, …); length columns + 1. */
  separators: string[];
  /** Cells as raw LaTeX, one array per row. */
  rows: string[][];
  /** The row end each row had (`\\`, `\\[2pt]`); "" for a last row
   *  without one. */
  rowEnds: string[];
  /** Rule lines before each row; the extra last entry holds those
   *  after the last row (length rows + 1). */
  rules: string[][];
  /** \multicolumn or \multirow present: cells span, so row and column
   *  changes are off (cell text stays editable). */
  hasSpans: boolean;
  /** Indentation of the \begin line, for writing the table back. */
  indent: string;
}

/** Parse a column spec into columns and the separators around them. */
export function parseColumnSpec(spec: string): {
  columns: TableColumn[];
  separators: string[];
} {
  // *{n}{cols} repeats: expand first.
  let expanded = spec;
  for (let guard = 0; guard < 20; guard++) {
    const star = /\*\s*\{(\d+)\}/.exec(expanded);
    if (star === null) break;
    const body = group(expanded, star.index + star[0].length);
    if (body === null) break;
    expanded =
      expanded.slice(0, star.index) +
      body.inner.repeat(Number(star[1])) +
      expanded.slice(body.end);
  }
  const columns: TableColumn[] = [];
  const separators: string[] = [""];
  let prefix = "";
  let i = 0;
  while (i < expanded.length) {
    const ch = expanded[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "|") {
      separators[separators.length - 1] += ch;
      i++;
      continue;
    }
    if (
      (ch === "@" || ch === "!" || ch === ">" || ch === "<") &&
      expanded[i + 1] !== undefined
    ) {
      const arg = group(expanded, i + 1);
      const text = arg === null ? ch : expanded.slice(i, arg.end);
      i = arg === null ? i + 1 : arg.end;
      if (ch === ">") prefix += text;
      else if (ch === "<" && columns.length > 0)
        columns[columns.length - 1].raw += text;
      else separators[separators.length - 1] += text;
      continue;
    }
    // A column: a letter, then its arguments.
    let end = i + 1;
    const args = "pmb".includes(ch) ? 1 : "wW".includes(ch) ? 2 : 0;
    if (expanded[end] === "[") {
      const close = expanded.indexOf("]", end);
      if (close !== -1) end = close + 1;
    }
    for (let k = 0; k < args; k++) {
      const arg = group(expanded, end);
      if (arg === null) break;
      end = arg.end;
    }
    const raw = prefix + expanded.slice(i, end);
    prefix = "";
    columns.push({ raw, align: /^[lcr]$/.test(raw) ? (raw as Align) : null });
    separators.push("");
    i = end;
  }
  return { columns, separators };
}

/** The column spec text for columns and separators. */
export function columnSpec(grid: Pick<TableGrid, "columns" | "separators">): string {
  return (
    grid.separators[0] +
    grid.columns.map((c, i) => c.raw + grid.separators[i + 1]).join("")
  );
}

/** Where a tabular-like environment starts and ends in a source. */
export interface TableRange {
  from: number;
  to: number;
}

const BEGIN_RE = /\\begin\{(tabular\*?|tabularx|array)\}/g;

/** The innermost table environment containing `pos`, if any. */
export function tableAt(source: string, pos: number): TableRange | null {
  let best: TableRange | null = null;
  for (const m of source.matchAll(BEGIN_RE)) {
    const from = m.index;
    if (from > pos) break;
    const env = m[1];
    // Matching \end, counting nested same-name environments.
    const tagRe = new RegExp(`\\\\(begin|end)\\{${env.replace("*", "\\*")}\\}`, "g");
    tagRe.lastIndex = from;
    let depth = 0;
    let to = -1;
    for (let t = tagRe.exec(source); t !== null; t = tagRe.exec(source)) {
      depth += t[1] === "begin" ? 1 : -1;
      if (depth === 0) {
        to = t.index + t[0].length;
        break;
      }
    }
    if (to !== -1 && pos <= to && (best === null || from >= best.from)) {
      best = { from, to };
    }
  }
  return best;
}

/** Rule commands that sit between rows. */
const RULE_RE =
  /^(?:\\(?:hline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot)\b|\\(?:cline|cmidrule|addlinespace|specialrule)\b(?:\([^)]*\))?(?:\[[^\]]*\])?(?:\{[^}]*\})*|%[^\n]*)/;

/** Split text on `sep` at brace depth 0, skipping escaped characters. */
function splitTop(text: string, isSep: (at: number) => number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "%") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    if (depth === 0) {
      const len = isSep(i);
      if (len > 0) {
        parts.push(text.slice(start, i));
        start = i + len;
        i += len - 1;
        continue;
      }
    }
    if (ch === "\\") i++;
  }
  parts.push(text.slice(start));
  return parts;
}

/** Parse the table environment at `range` of `source`; null when it is
 *  not one the grid understands. */
export function parseTable(source: string, range: TableRange): TableGrid | null {
  const text = source.slice(range.from, range.to);
  const begin = /^\\begin\{(tabular\*?|tabularx|array)\}/.exec(text);
  if (begin === null || !ENVS.includes(begin[1])) return null;
  const env = begin[1];
  let at = begin[0].length;
  // [pos] option, then the width for tabular* / tabularx.
  const option = /^\s*\[[^\]]*\]/.exec(text.slice(at));
  if (option !== null) at += option[0].length;
  if (env === "tabular*" || env === "tabularx") {
    const width = group(text, at);
    if (width === null) return null;
    at = width.end;
  }
  const head = text.slice(0, at);
  const spec = group(text, at);
  if (spec === null) return null;
  const endTag = `\\end{${env}}`;
  if (!text.endsWith(endTag)) return null;
  const body = text.slice(spec.end, text.length - endTag.length);

  const { columns, separators } = parseColumnSpec(spec.inner);
  // Rows end at \\ (with an optional [skip]) or \tabularnewline.
  const ends: string[] = [];
  const segments = splitTop(body, (i) => {
    const m = /^(\\\\(?:\s*\[[^\]]*\])?|\\tabularnewline\b)/.exec(
      body.slice(i, i + 40),
    );
    if (m === null) return 0;
    ends.push(m[0]);
    return m[0].length;
  });
  const rows: string[][] = [];
  const rowEnds: string[] = [];
  const rules: string[][] = [];
  let pending: string[] = [];
  segments.forEach((segment, index) => {
    let rest = segment;
    for (;;) {
      rest = rest.replace(/^\s+/, "");
      const rule = RULE_RE.exec(rest);
      if (rule === null) break;
      pending.push(rule[0].trim());
      rest = rest.slice(rule[0].length);
    }
    const content = rest.trim();
    const isLast = index === segments.length - 1;
    if (content.length === 0 && (isLast || index >= ends.length)) return;
    rows.push(
      splitTop(content, (i) => (content[i] === "&" ? 1 : 0)).map((c) => c.trim()),
    );
    rowEnds.push(index < ends.length ? ends[index] : "");
    rules.push(pending);
    pending = [];
  });
  rules.push(pending);

  const lineStart = source.lastIndexOf("\n", range.from - 1) + 1;
  const indent = /^[ \t]*/.exec(source.slice(lineStart, range.from))?.[0] ?? "";
  const grid: TableGrid = {
    head,
    env,
    columns,
    separators,
    rows,
    rowEnds,
    rules,
    hasSpans: /\\multi(?:column|row)\b/.test(body),
    indent,
  };
  // Rows shorter than the spec get empty cells, so the grid is square.
  for (const row of grid.rows) {
    let width = row.reduce((sum, cell) => sum + parseCell(cell).cols, 0);
    for (; width < columns.length; width++) row.push("");
  }
  return grid;
}

/** Write the table back: one row per line, `&`s aligned. */
export function serializeTable(grid: TableGrid): string {
  const inner = `${grid.indent}  `;
  const widths: number[] = [];
  if (!grid.rows.some((row) => row.some((cell) => cell.includes("\n")))) {
    for (const row of grid.rows) {
      row.forEach((cell, c) => {
        // Width per column, but the last cell of a row is never padded.
        if (c < row.length - 1) widths[c] = Math.max(widths[c] ?? 0, cell.length);
      });
    }
  }
  const lines = [`${grid.head}{${columnSpec(grid)}}`];
  grid.rows.forEach((row, r) => {
    for (const rule of grid.rules[r] ?? []) lines.push(inner + rule);
    const cells = row.map((cell, c) =>
      c < row.length - 1 ? cell.padEnd(widths[c] ?? 0) : cell,
    );
    const end = grid.rowEnds[r] ?? "\\\\";
    lines.push(`${inner}${cells.join(" & ")}${end === "" ? "" : ` ${end}`}`.trimEnd());
  });
  for (const rule of grid.rules[grid.rows.length] ?? []) lines.push(inner + rule);
  lines.push(`${grid.indent}\\end{${grid.env}}`);
  return lines.join("\n");
}

// --- Layout: raw cells placed on the logical grid ------------------------

/** A raw cell placed on the grid. */
export interface PlacedCell {
  row: number;
  /** Index into `grid.rows[row]`. */
  index: number;
  /** The first column it covers. */
  col: number;
  cols: number;
  /** Rows it covers, cut at the table's end. */
  rows: number;
  content: string;
  /** A placeholder below a \multirow: the cell above owns this place. */
  covered: boolean;
}

export interface TableLayout {
  /** Columns: the spec's, or more when a row has more cells. */
  width: number;
  /** The raw cells of each row, in order. */
  cells: PlacedCell[][];
  /** [row][column]: the cell that shows there (for a place below a
   *  \multirow, the cell that starts it); undefined past a short row. */
  owner: (PlacedCell | undefined)[][];
}

/** Where each cell sits, with \multicolumn and \multirow spans. */
export function layoutTable(grid: TableGrid): TableLayout {
  const cells = grid.rows.map((row, r) => {
    let col = 0;
    return row.map((raw, index): PlacedCell => {
      const cell = parseCell(raw);
      const placed = {
        row: r,
        index,
        col,
        cols: cell.cols,
        rows: Math.min(cell.rows, grid.rows.length - r),
        content: cell.content,
        covered: false,
      };
      col += cell.cols;
      return placed;
    });
  });
  const width = Math.max(
    grid.columns.length,
    ...cells.map((row) => row.reduce((sum, p) => sum + p.cols, 0)),
  );
  const owner: (PlacedCell | undefined)[][] = grid.rows.map(() =>
    Array.from({ length: width }, () => undefined),
  );
  cells.forEach((row, r) => {
    for (const placed of row) {
      if (owner[r][placed.col] !== undefined) {
        // A \multirow above already owns this place.
        placed.covered = true;
        placed.rows = 1;
        continue;
      }
      for (let rr = r; rr < r + placed.rows; rr++) {
        for (let c = placed.col; c < placed.col + placed.cols; c++)
          owner[rr][c] = placed;
      }
    }
  });
  return { width, cells, owner };
}

/** A rectangle of cells, first and last row and column included. */
export interface CellRange {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

/** The range grown until no span sticks out of it, corners ordered. */
export function expandRange(grid: TableGrid, range: CellRange): CellRange {
  const { owner, width } = layoutTable(grid);
  let r0 = Math.max(0, Math.min(range.r0, range.r1));
  let r1 = Math.min(grid.rows.length - 1, Math.max(range.r0, range.r1));
  let c0 = Math.max(0, Math.min(range.c0, range.c1));
  let c1 = Math.min(width - 1, Math.max(range.c0, range.c1));
  for (let changed = true; changed;) {
    changed = false;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const o = owner[r][c];
        if (o === undefined) continue;
        const [nr0, nr1] = [Math.min(r0, o.row), Math.max(r1, o.row + o.rows - 1)];
        const [nc0, nc1] = [Math.min(c0, o.col), Math.max(c1, o.col + o.cols - 1)];
        if (nr0 !== r0 || nr1 !== r1 || nc0 !== c0 || nc1 !== c1) {
          [r0, r1, c0, c1] = [nr0, nr1, nc0, nc1];
          changed = true;
        }
      }
    }
  }
  return { r0, c0, r1, c1 };
}

/** The text shown at a place (the content of the cell that owns it). */
export function cellText(grid: TableGrid, row: number, col: number): string {
  return layoutTable(grid).owner[row]?.[col]?.content ?? "";
}

// --- Edits (each returns a new grid) -------------------------------------

export function clone(grid: TableGrid): TableGrid {
  return {
    ...grid,
    columns: grid.columns.map((c) => ({ ...c })),
    separators: [...grid.separators],
    rows: grid.rows.map((row) => [...row]),
    rowEnds: [...grid.rowEnds],
    rules: grid.rules.map((r) => [...r]),
  };
}

/** Append empty cells to a row until it covers `width` columns. */
function padRow(grid: TableGrid, row: number, width: number) {
  const cells = grid.rows[row];
  let have = cells.reduce((sum, cell) => sum + parseCell(cell).cols, 0);
  for (; have < width; have++) cells.push("");
}

/** A raw cell with its span changed. */
function respan(raw: string, cols: number, rows: number): string {
  const cell = parseCell(raw);
  const next = { ...cell, cols, rows };
  // A merge shrunk back to one column loses its \multicolumn.
  if (cell.cols > 1 && cols === 1) next.colSpec = null;
  return buildCell(next);
}

/** Insert an empty row before index `at` (rows.length appends). Rules
 *  stay where they are relative to the table: the new row takes the
 *  rules that stood above row `at` (\toprule stays on top), and an
 *  appended row goes above the closing rules (\bottomrule). A row added
 *  inside a \multirow makes it one row taller. */
export function insertRow(grid: TableGrid, at: number): TableGrid {
  const layout = layoutTable(grid);
  const next = clone(grid);
  for (const row of layout.cells.slice(0, at)) {
    for (const p of row) {
      if (!p.covered && p.rows > 1 && p.row + p.rows - 1 >= at) {
        next.rows[p.row][p.index] = respan(
          grid.rows[p.row][p.index],
          p.cols,
          p.rows + 1,
        );
      }
    }
  }
  next.rows.splice(
    at,
    0,
    Array.from({ length: Math.max(layout.width, 1) }, () => ""),
  );
  next.rowEnds.splice(at, 0, "\\\\");
  if (at < grid.rows.length) next.rules.splice(at + 1, 0, []);
  else next.rules.splice(at, 0, []);
  // The table's last row may have had no \\: it needs one now.
  next.rowEnds = next.rowEnds.map((end, i) =>
    end === "" && i < next.rows.length - 1 ? "\\\\" : end,
  );
  return next;
}

/** Delete row `at`; rules above it stay above the row that follows. A
 *  \multirow through the row gets shorter; one starting in it moves
 *  down to the next row. */
export function deleteRow(grid: TableGrid, at: number): TableGrid {
  if (grid.rows.length <= 1) return grid;
  const layout = layoutTable(grid);
  const next = clone(grid);
  for (const row of layout.cells.slice(0, at)) {
    for (const p of row) {
      if (!p.covered && p.rows > 1 && p.row + p.rows - 1 >= at) {
        next.rows[p.row][p.index] = respan(
          grid.rows[p.row][p.index],
          p.cols,
          p.rows - 1,
        );
      }
    }
  }
  if (at + 1 < grid.rows.length) {
    // Right to left, so earlier indices stay valid.
    const starts = layout.cells[at].filter((p) => !p.covered && p.rows > 1).reverse();
    for (const p of starts) {
      const below = layout.cells[at + 1].filter(
        (q) => q.covered && q.col >= p.col && q.col < p.col + p.cols,
      );
      if (below.length === 0) continue;
      next.rows[at + 1].splice(
        below[0].index,
        below.length,
        respan(grid.rows[at][p.index], p.cols, p.rows - 1),
      );
    }
  }
  const [above] = next.rules.splice(at, 1);
  next.rules[at] = [...above, ...next.rules[at]];
  next.rows.splice(at, 1);
  next.rowEnds.splice(at, 1);
  return next;
}

/** Insert an empty, left-aligned column before index `at`. A merged
 *  cell the new column falls inside gets one column wider. */
export function insertColumn(grid: TableGrid, at: number): TableGrid {
  const layout = layoutTable(grid);
  const next = clone(grid);
  // Vertical rules between all columns (|l|l|): the new one gets one too.
  const inner = grid.separators.slice(1, -1);
  const sep = inner.length > 0 && inner.every((s) => s.includes("|")) ? "|" : "";
  const specAt = Math.min(at, next.columns.length);
  next.columns.splice(specAt, 0, { raw: "l", align: "l" });
  next.separators.splice(specAt + 1, 0, sep);
  layout.cells.forEach((cells, r) => {
    const inside = cells.find((p) => p.col < at && at < p.col + p.cols);
    if (inside !== undefined) {
      next.rows[r][inside.index] = respan(
        grid.rows[r][inside.index],
        inside.cols + 1,
        parseCell(grid.rows[r][inside.index]).rows,
      );
      return;
    }
    const index = cells.findIndex((p) => p.col >= at);
    if (index !== -1) next.rows[r].splice(index, 0, "");
    else if (cells.reduce((sum, p) => sum + p.cols, 0) >= at) next.rows[r].push("");
  });
  return next;
}

/** Delete column `at` (never the last one). A merged cell over it gets
 *  one column narrower. */
export function deleteColumn(grid: TableGrid, at: number): TableGrid {
  const layout = layoutTable(grid);
  if (layout.width <= 1) return grid;
  const next = clone(grid);
  if (at < next.columns.length && next.columns.length > 1) {
    next.columns.splice(at, 1);
    // Drop an inner separator next to the column; the outer ones stay.
    next.separators.splice(at === 0 ? 1 : at, 1);
  }
  layout.cells.forEach((cells, r) => {
    const p = cells.find((q) => q.col <= at && at < q.col + q.cols);
    if (p === undefined) return;
    if (p.cols > 1) {
      next.rows[r][p.index] = respan(
        grid.rows[r][p.index],
        p.cols - 1,
        parseCell(grid.rows[r][p.index]).rows,
      );
    } else {
      next.rows[r].splice(p.index, 1);
    }
  });
  return next;
}

/** Set a column's alignment (plain l/c/r columns become that letter). */
export function setAlign(grid: TableGrid, at: number, align: Align): TableGrid {
  const next = clone(grid);
  if (at >= next.columns.length) return next;
  next.columns[at] = { raw: align, align };
  return next;
}

/** Set the LaTeX shown at a place; a merged cell keeps its wrapper. */
export function setCell(
  grid: TableGrid,
  row: number,
  col: number,
  text: string,
): TableGrid {
  const next = clone(grid);
  if (row >= next.rows.length) return next;
  padRow(next, row, col + 1);
  const owner = layoutTable(next).owner[row][col];
  if (owner === undefined) return next;
  next.rows[owner.row][owner.index] = withContent(
    next.rows[owner.row][owner.index],
    text,
  );
  return next;
}

/** The column spec for a merged cell: centred, keeping the vertical
 *  rules on its outer edges. */
function mergedSpec(grid: TableGrid, c0: number, c1: number): string {
  const left = c0 === 0 && (grid.separators[0] ?? "").includes("|") ? "|" : "";
  const right = (grid.separators[c1 + 1] ?? "").includes("|") ? "|" : "";
  return `${left}c${right}`;
}

/**
 * Merge a range into one cell: across columns with \multicolumn, down
 * rows with \multirow (both for a block). The texts join with spaces
 * in reading order. The range first grows to whole merged cells.
 */
export function mergeCells(grid: TableGrid, range: CellRange): TableGrid {
  const { r0, c0, r1, c1 } = expandRange(grid, range);
  if (r0 === r1 && c0 === c1) return grid;
  const next = clone(grid);
  for (let r = r0; r <= r1; r++) padRow(next, r, c1 + 1);
  const layout = layoutTable(next);
  const texts: string[] = [];
  const seen = new Set<PlacedCell>();
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const o = layout.owner[r][c];
      if (o === undefined || seen.has(o)) continue;
      seen.add(o);
      if (o.content.trim() !== "") texts.push(o.content.trim());
    }
  }
  const cols = c1 - c0 + 1;
  const rows = r1 - r0 + 1;
  const colSpec = cols > 1 ? mergedSpec(next, c0, c1) : null;
  for (let r = r0; r <= r1; r++) {
    const inside = layout.cells[r].filter(
      (p) => p.col >= c0 && p.col + p.cols - 1 <= c1,
    );
    if (inside.length === 0) continue;
    const cell =
      r === r0
        ? buildCell({ cols, rows, colSpec, multirow: null, content: texts.join(" ") })
        : cols > 1
          ? `\\multicolumn{${cols}}{${colSpec}}{}`
          : "";
    next.rows[r].splice(inside[0].index, inside.length, cell);
  }
  return next;
}

/** Split the merged cell at a place back into single cells; its text
 *  stays in the first. */
export function unmergeCell(grid: TableGrid, row: number, col: number): TableGrid {
  const layout = layoutTable(grid);
  const o = layout.owner[row]?.[col];
  if (o === undefined || (o.cols === 1 && o.rows === 1)) return grid;
  const next = clone(grid);
  const parsed = parseCell(grid.rows[o.row][o.index]);
  const first =
    o.cols > 1 ? parsed.content : buildCell({ ...parsed, rows: 1, multirow: null });
  next.rows[o.row].splice(
    o.index,
    1,
    first,
    ...Array.from({ length: o.cols - 1 }, () => ""),
  );
  for (let r = o.row + 1; r < o.row + o.rows; r++) {
    const below = layout.cells[r].filter(
      (p) => p.covered && p.col >= o.col && p.col < o.col + o.cols,
    );
    if (below.length === 0) continue;
    next.rows[r].splice(
      below[0].index,
      below.length,
      ...Array.from({ length: o.cols }, () => ""),
    );
  }
  return next;
}

/** Whether the place belongs to a merged cell. */
export function isMerged(grid: TableGrid, row: number, col: number): boolean {
  const o = layoutTable(grid).owner[row]?.[col];
  return o !== undefined && (o.cols > 1 || o.rows > 1);
}

/** Plain text as LaTeX: the characters LaTeX treats specially escaped. */
export function escapeLatex(text: string): string {
  return text
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([&%$#_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

/**
 * Paste spreadsheet text (tab-separated rows, as Excel, Numbers or
 * Sheets copy them) starting at a cell; the grid grows to fit. Cells
 * arrive as plain text, so LaTeX specials are escaped.
 */
export function pasteCells(
  grid: TableGrid,
  row: number,
  col: number,
  text: string,
): TableGrid {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  const cells = lines.map((line) => line.split("\t"));
  let next = clone(grid);
  const needCols = col + Math.max(...cells.map((c) => c.length));
  while (layoutTable(next).width < needCols) {
    next = insertColumn(next, layoutTable(next).width);
  }
  while (next.rows.length < row + cells.length)
    next = insertRow(next, next.rows.length);
  cells.forEach((values, r) => {
    values.forEach((value, c) => {
      next = setCell(next, row + r, col + c, escapeLatex(value.trim()));
    });
  });
  return next;
}
