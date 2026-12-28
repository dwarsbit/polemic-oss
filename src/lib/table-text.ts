/**
 * Tables in plain text: Markdown's, and comma or semicolon separated
 * values. Both are read strictly, because a paste that looks a little
 * like one is usually just text.
 */

import { detectDelimiter, parseWith } from "@/lib/csv";
import { allNumeric, escapeLatex, guardCell, looksNumeric } from "@/lib/latex-text";
import type { Align } from "@/lib/table-columns";

const DELIMITER_ROW = /^\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?$/;

/** The parts of Markdown that a table cell can hold. */
const INLINE = new RegExp(
  [
    /\$(?<math>[^$\s](?:[^$]*[^$\s])?)\$(?!\d)/,
    /`(?<code>[^`]+)`/,
    /(?<![\w*])\*\*(?<bold>[^\s*](?:.*?\S)?)\*\*/,
    /(?<!\w)__(?<strong>[^\s_](?:.*?\S)?)__(?!\w)/,
    /(?<![\w*])\*(?<italic>[^\s*](?:[^*]*[^\s*])?)\*/,
    /(?<!\w)_(?<emphasis>[^\s_](?:[^_]*[^\s_])?)_(?!\w)/,
    /!?\[(?<link>[^\]]+)\]\([^)]*\)/,
    /<(?<raise>su[pb])>(?<raised>[^<]*)<\/su[pb]>/,
    /(?<newline><br\s*\/?>)/,
    /\\(?<escaped>[\\`*_{}[\]()#+\-.!|$<>~])/,
  ]
    .map((part) => part.source)
    .join("|"),
  "gu",
);

/** A Markdown cell as LaTeX, or as its text alone. */
function inline(markdown: string, format: boolean): string {
  let out = "";
  let at = 0;
  const plain = (text: string) => (format ? escapeLatex(text) : text);
  const wrap = (command: string, text: string) =>
    format ? `\\${command}{${inline(text, format)}}` : inline(text, format);
  for (const m of markdown.matchAll(INLINE)) {
    out += plain(markdown.slice(at, m.index));
    at = m.index + m[0].length;
    const g = m.groups!;
    if (g.math !== undefined) out += `$${g.math}$`;
    else if (g.code !== undefined)
      out += format ? `\\texttt{${escapeLatex(g.code)}}` : g.code;
    else if (g.bold !== undefined) out += wrap("textbf", g.bold);
    else if (g.strong !== undefined) out += wrap("textbf", g.strong);
    else if (g.italic !== undefined) out += wrap("textit", g.italic);
    else if (g.emphasis !== undefined) out += wrap("textit", g.emphasis);
    else if (g.link !== undefined) out += inline(g.link, format);
    else if (g.raised !== undefined)
      out += wrap(g.raise === "sup" ? "textsuperscript" : "textsubscript", g.raised);
    else if (g.newline !== undefined) out += " ";
    else out += plain(g.escaped);
  }
  return out + plain(markdown.slice(at));
}

export interface MarkdownTable {
  /** The cells as LaTeX, and as their text alone. */
  latex: string[][];
  cells: string[][];
  /** What the row of dashes says; null for a column it leaves open. */
  aligns: (Align | null)[];
}

/** A paste that is one Markdown table; null for anything else. */
export function readMarkdownTable(text: string): MarkdownTable | null {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim());
  if (lines.length < 2 || !lines.every((line) => line.includes("|"))) return null;
  if (!DELIMITER_ROW.test(lines[1])) return null;
  const split = (line: string) =>
    line
      .replace(/^\||(?<!\\)\|$/g, "")
      .split(/(?<!\\)\|/)
      .map((cell) => cell.trim());
  const dashes = split(lines[1]);
  const width = dashes.length;
  const rows = [lines[0], ...lines.slice(2)].map(split);
  if (width < 2 || rows[0].length !== width) return null;
  const read = (format: boolean) =>
    rows.map((row) =>
      Array.from({ length: width }, (_, c) => inline(row[c] ?? "", format).trim()),
    );
  return {
    latex: read(true).map((row) => row.map(guardCell)),
    cells: read(false),
    aligns: dashes.map((cell) => {
      const end = cell.endsWith(":");
      if (cell.startsWith(":")) return end ? "c" : "l";
      return end ? "r" : null;
    }),
  };
}

/** A paste that is comma or semicolon separated values. Sentences have
 *  commas too, so every line has to have as many of them, none followed
 *  by a space, and there has to be a number or a third column. */
export function cellsFromCsv(text: string): string[][] | null {
  if (/[\t\\{}=]/.test(text)) return null;
  const delimiter = detectDelimiter(text);
  if (delimiter === "\t") return null;
  if (/[,;][ \u00a0]/.test(text.replace(/"(?:[^"]|"")*"/g, "")) && delimiter === ",")
    return null;
  const rows = parseWith(text, delimiter);
  const width = rows[0]?.length ?? 0;
  if (rows.length < 2 || width < 2 || !rows.every((row) => row.length === width))
    return null;
  const body = rows.slice(1);
  const numbers = rows[0].some((_, c) => allNumeric(body.map((row) => row[c])));
  if (width < 3 && !numbers) return null;
  // Three words with commas on every line: a list, not a table.
  if (!numbers && !body.some((row) => row.some(looksNumeric))) {
    if (rows.length < 3 || rows.some((row) => row.some((cell) => cell.length > 80)))
      return null;
  }
  return rows.map((row) => row.map((cell) => cell.trim()));
}
