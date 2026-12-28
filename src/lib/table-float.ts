/**
 * A table's source as the Visual face edits it: a float
 * (`\begin{table}…\end{table}`) with the tabular inside, its caption and
 * its label, or a table that runs over pages, which has those itself.
 */

import { group } from "@/lib/table-cells";
import { headerRows } from "@/lib/table-borders";
import {
  layoutTable,
  parseTable,
  serializeTable,
  tableAt,
  TABLE_BEGIN,
  type TableGrid,
} from "@/lib/table-grid";
import { continuedFoot, type LongTable } from "@/lib/table-long";
import { estimatedLetters, fitToPage, isPageWide, withLong } from "@/lib/table-width";

/** The first table in a float's source the grid understands. */
export function tableIn(
  src: string,
): { from: number; to: number; grid: TableGrid } | null {
  const at = src.search(TABLE_BEGIN);
  if (at === -1) return null;
  const range = tableAt(src, at);
  if (range === null) return null;
  const grid = parseTable(src, range);
  return grid === null ? null : { ...range, grid };
}

/** The source with the table between `from` and `to` replaced. */
export function replaceTable(
  src: string,
  from: number,
  to: number,
  latex: string,
): string {
  return src.slice(0, from) + latex + src.slice(to);
}

/** Where the caption's text sits: between `from` and `to`. */
export interface CaptionRange {
  /** The \caption command's start. */
  start: number;
  /** After its closing brace. */
  end: number;
  from: number;
  to: number;
  text: string;
}

/** The float's \caption, if it has one. */
export function findCaption(src: string): CaptionRange | null {
  const m = /\\caption\s*(?:\[[^\]]*\])?/.exec(src);
  if (m === null) return null;
  const body = group(src, m.index + m[0].length);
  if (body === null) return null;
  const from = src.indexOf("{", m.index + m[0].length) + 1;
  return {
    start: m.index,
    end: body.end,
    from,
    to: body.end - 1,
    text: body.inner,
  };
}

/** The float's \label key, if it has one. */
export function findLabel(src: string): string | null {
  return /\\label\s*\{([^}]*)\}/.exec(src)?.[1] ?? null;
}

/** The source with the caption's text changed. */
export function setCaptionText(src: string, text: string): string {
  const caption = findCaption(src);
  if (caption === null) return src;
  return src.slice(0, caption.from) + text + src.slice(caption.to);
}

/** The indentation of the line holding `at`. */
function indentAt(src: string, at: number): string {
  const lineStart = src.lastIndexOf("\n", at - 1) + 1;
  return /^[ \t]*/.exec(src.slice(lineStart))?.[0] ?? "";
}

/** Add an empty caption above the table (tables take it on top). */
export function addCaption(src: string): string {
  if (findCaption(src) !== null) return src;
  if (isLongTable(src)) {
    return changeLong(src, (long) => ({
      ...long,
      caption: `\\caption{}${long.caption ?? ""}`,
    }));
  }
  const at = src.search(TABLE_BEGIN);
  if (at === -1) return src;
  const lineStart = src.lastIndexOf("\n", at - 1) + 1;
  const indent = indentAt(src, at);
  return `${src.slice(0, lineStart)}${indent}\\caption{}\n${src.slice(lineStart)}`;
}

/** Take the caption out, with its line when it stands alone. */
export function removeCaption(src: string): string {
  const caption = findCaption(src);
  if (caption === null) return src;
  if (isLongTable(src)) {
    return changeLong(src, (long) => {
      const row = long.caption ?? "";
      const at = findCaption(row);
      const rest =
        at === null ? "" : `${row.slice(0, at.start)}${row.slice(at.end)}`.trim();
      return { ...long, caption: rest === "" ? null : rest };
    });
  }
  const lineStart = src.lastIndexOf("\n", caption.start - 1) + 1;
  const lineEnd = src.indexOf("\n", caption.end);
  const before = src.slice(lineStart, caption.start);
  const after = src.slice(caption.end, lineEnd === -1 ? src.length : lineEnd);
  if (before.trim() === "" && after.trim() === "" && lineEnd !== -1) {
    return src.slice(0, lineStart) + src.slice(lineEnd + 1);
  }
  return src.slice(0, caption.start) + src.slice(caption.end);
}

// --- Around the table: its environment and text size ----------------------

/** Text sizes of a table, from the document's own down. */
export const TABLE_SIZES = ["normal", "small", "footnotesize", "scriptsize"] as const;
export type TableSize = (typeof TABLE_SIZES)[number];

const SIZE_RE =
  /\\(tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge)\b[ \t]*/;

/** The float's source up to its table, the caption's text blanked. */
function beforeTable(src: string): string {
  const table = tableIn(src);
  const caption = findCaption(src);
  let head = src.slice(0, table?.from ?? 0);
  if (caption !== null && caption.end <= head.length) {
    head =
      head.slice(0, caption.start) +
      " ".repeat(caption.end - caption.start) +
      head.slice(caption.end);
  }
  return head;
}

/** The size of the table's text; null for one the menu doesn't have. */
export function tableSize(src: string): TableSize | null {
  if (isLongTable(src)) return wrappersOf(src).size;
  const name = SIZE_RE.exec(beforeTable(src))?.[1];
  if (name === undefined || name === "normalsize") return "normal";
  return (TABLE_SIZES as readonly string[]).includes(name) ? (name as TableSize) : null;
}

/** Set the size of the table's text: a command right above the table. */
export function setTableSize(src: string, size: TableSize): string {
  if (isLongTable(src)) return wrapLong(src, { size });
  let next = src;
  const old = SIZE_RE.exec(beforeTable(next));
  if (old !== null) {
    const lineStart = next.lastIndexOf("\n", old.index - 1) + 1;
    const end = old.index + old[0].length;
    const alone = next.slice(lineStart, old.index).trim() === "" && next[end] === "\n";
    next = alone
      ? next.slice(0, lineStart) + next.slice(end + 1)
      : next.slice(0, old.index) + next.slice(end);
  }
  const table = tableIn(next);
  if (size === "normal" || table === null) return next;
  const lineStart = next.lastIndexOf("\n", table.from - 1) + 1;
  const indent = indentAt(next, table.from);
  if (next.slice(lineStart, table.from).trim() !== "") {
    return `${next.slice(0, table.from)}\\${size} ${next.slice(table.from)}`;
  }
  return `${next.slice(0, lineStart)}${indent}\\${size}\n${next.slice(lineStart)}`;
}

/** The environments a table float can have, by what they do. */
const FLOATS: Record<string, { sideways: boolean; across: boolean }> = {
  table: { sideways: false, across: false },
  "table*": { sideways: false, across: true },
  sidewaystable: { sideways: true, across: false },
  "sidewaystable*": { sideways: true, across: true },
};

export interface FloatShape {
  /** Turned a quarter, on a page of its own. */
  sideways: boolean;
  /** Across both columns of a page set in two. */
  across: boolean;
}

function floatEnv(src: string): string | null {
  const env = /^\s*\\begin\{([^}]+)\}/.exec(src)?.[1];
  return env !== undefined && env in FLOATS ? env : null;
}

/** How the table stands on the page; null for another environment. */
export function floatShape(src: string): FloatShape | null {
  if (isLongTable(src)) return { sideways: wrappersOf(src).sideways, across: false };
  const env = floatEnv(src);
  return env === null ? null : FLOATS[env];
}

/** Turn the table, or let a float take both columns. */
export function setFloatShape(src: string, change: Partial<FloatShape>): string {
  if (isLongTable(src)) {
    return change.sideways === undefined
      ? src
      : wrapLong(src, { sideways: change.sideways });
  }
  const env = floatEnv(src);
  if (env === null) return src;
  const shape = { ...FLOATS[env], ...change };
  const next = `${shape.sideways ? "sidewaystable" : "table"}${shape.across ? "*" : ""}`;
  if (next === env) return src;
  const begin = `\\begin{${env}}`;
  const end = `\\end{${env}}`;
  const from = src.indexOf(begin);
  const to = src.lastIndexOf(end);
  if (to === -1) return src;
  return (
    src.slice(0, from) +
    `\\begin{${next}}` +
    src.slice(from + begin.length, to) +
    `\\end{${next}}` +
    src.slice(to + end.length)
  );
}

// --- Tables that run over pages -------------------------------------------

/** What stands around one: its text size, and a page on its side. */
const WRAPPED =
  /^\s*((?:\\begin\{(?:landscape|small|footnotesize|scriptsize)\}\s*)*)(\\begin\{(longtable|xltabular)\}[\s\S]*\\end\{\3\})((?:\s*\\end\{(?:landscape|small|footnotesize|scriptsize)\})*)\s*$/;

/** Whether the source is one table that runs over pages, with nothing
 *  around it but its text size and orientation. */
export function isLongTable(src: string): boolean {
  const m = WRAPPED.exec(src);
  if (m === null) return false;
  // One table, not everything from the first to the last.
  const range = tableAt(m[2], 0);
  return range !== null && range.to === m[2].length;
}

interface Wrappers {
  size: TableSize;
  sideways: boolean;
}

function wrappersOf(src: string): Wrappers {
  const around = WRAPPED.exec(src)?.[1] ?? "";
  const size = TABLE_SIZES.find((name) => around.includes(`{${name}}`));
  return { size: size ?? "normal", sideways: around.includes("{landscape}") };
}

/** Put a table that runs over pages in the environments it needs. */
function wrapLong(src: string, change: Partial<Wrappers>): string {
  const { size, sideways } = { ...wrappersOf(src), ...change };
  const envs = [
    ...(sideways ? ["landscape"] : []),
    ...(size === "normal" ? [] : [size]),
  ];
  return [
    ...envs.map((env) => `\\begin{${env}}`),
    WRAPPED.exec(src)![2],
    ...envs.reverse().map((env) => `\\end{${env}}`),
  ].join("\n");
}

function changeLong(src: string, change: (long: LongTable) => LongTable): string {
  const table = tableIn(src);
  if (table === null || table.grid.long === null) return src;
  const grid = { ...table.grid, long: change(table.grid.long) };
  return replaceTable(src, table.from, table.to, serializeTable(grid));
}

const LABEL_RE = /\\label\s*\{[^}]*\}/;

/** What a float has besides its table, caption, label, size and
 *  centering; it can't move into a table that runs over pages. */
function besides(text: string): string {
  const caption = findCaption(text);
  const bare =
    caption === null ? text : text.slice(0, caption.start) + text.slice(caption.end);
  return bare
    .replace(LABEL_RE, "")
    .replace(/\\(?:centering|raggedright|noindent)\b/g, "")
    .replace(new RegExp(SIZE_RE, "g"), "")
    .replace(/(?<!\\)%[^\n]*/g, "")
    .trim();
}

/** The float as a table that continues on the next page, under
 *  `continued` at the foot of the page; null when the float holds more
 *  than the grid knows, such as two tables or a box around one. */
export function toLongTable(src: string, continued: string): string | null {
  const env = floatEnv(src);
  const table = tableIn(src);
  if (env === null || table === null || table.grid.env === "array") return null;
  const inner = /^\s*\\begin\{[^}]+\}(?:\s*\[[^\]]*\])?/.exec(src)![0].length;
  const before = src.slice(inner, table.from);
  const after = src.slice(table.to, src.lastIndexOf(`\\end{${env}}`));
  const notes = besides(after);
  if (besides(before) !== "" || TABLE_BEGIN.test(notes)) return null;

  const caption = findCaption(src);
  const label = LABEL_RE.exec(before + after)?.[0] ?? "";
  const row = (caption === null ? "" : src.slice(caption.start, caption.end)) + label;
  const width = layoutTable(table.grid).width;
  const closing = table.grid.rules[table.grid.rows.length];
  const rule = closing.includes("\\hline")
    ? "\\hline"
    : closing.includes("\\bottomrule")
      ? "\\midrule"
      : "";
  const grid = withLong(
    { ...table.grid, indent: "" },
    {
      caption: row === "" ? null : row,
      head: headerRows(table.grid),
      later: { intro: "" },
      foot: continuedFoot(continued, rule, width),
      lastFoot: "",
      width,
    },
  );
  const long = wrapLong(serializeTable(grid), {
    size: tableSize(src) ?? "normal",
    sideways: FLOATS[env].sideways,
  });
  // A note under the table goes on as text under it.
  return notes === "" ? long : `${long}\n\n${notes}`;
}

/** A table that runs over pages as a float that stays on one. */
export function toFloat(src: string): string | null {
  const table = tableIn(src);
  if (table === null || table.grid.long === null || !isLongTable(src)) return null;
  const { size, sideways } = wrappersOf(src);
  const { caption, lastFoot } = table.grid.long;
  const at = caption === null ? null : findCaption(caption);
  const label = LABEL_RE.exec(caption ?? "")?.[0];
  const grid = withLong({ ...table.grid, indent: "  " }, null);
  if (lastFoot !== null && lastFoot !== "")
    grid.rules[grid.rows.length] = [...grid.rules[grid.rows.length], lastFoot];
  const env = sideways ? "sidewaystable" : "table";
  return [
    `\\begin{${env}}${sideways ? "" : "[htbp]"}`,
    "  \\centering",
    ...(at === null ? [] : [`  ${caption!.slice(at.start, at.end)}`]),
    ...(label === undefined ? [] : [`  ${label}`]),
    ...(size === "normal" ? [] : [`  \\${size}`]),
    `  ${serializeTable(grid)}`,
    `\\end{${env}}`,
  ].join("\n");
}

// --- Fitting the whole float ----------------------------------------------

export type FitStep = "page" | "smaller" | "sideways";

/**
 * Make a table that is too wide fit, one step further each time: as
 * wide as the page's text (across both columns when one is too narrow
 * to read it), then in smaller letters, then on its side. null when
 * nothing is left to try.
 */
export function fitFloat(
  src: string,
  twoColumns: boolean,
): { src: string; step: FitStep } | null {
  const table = tableIn(src);
  if (table === null || table.grid.env === "array") return null;
  if (!isPageWide(table.grid))
    return { src: fitToPageWidth(src, twoColumns), step: "page" };
  const size = tableSize(src);
  if (size === "normal") return { src: setTableSize(src, "small"), step: "smaller" };
  if (size === "small")
    return { src: setTableSize(src, "footnotesize"), step: "smaller" };
  const shape = floatShape(src);
  if (shape !== null && !shape.sideways)
    return { src: setFloatShape(src, { sideways: true }), step: "sideways" };
  return null;
}

/** Letters above which one column of two is too narrow to read a table in. */
const ACROSS_LETTERS = 60;

/** The table as wide as the page's text, or as its column's. */
export function fitToPageWidth(src: string, twoColumns: boolean): string {
  const table = tableIn(src);
  if (table === null) return src;
  const shape = floatShape(src);
  let next = src;
  let narrow = twoColumns && shape !== null && !shape.across && !shape.sideways;
  if (narrow && estimatedLetters(table.grid) > ACROSS_LETTERS) {
    next = setFloatShape(src, { across: true });
    narrow = false;
  }
  const at = tableIn(next) ?? table;
  return replaceTable(next, at.from, at.to, serializeTable(fitToPage(at.grid, narrow)));
}
