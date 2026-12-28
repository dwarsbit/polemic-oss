/**
 * Tables that run over pages (longtable, and xltabular when they are as
 * wide as the page). Such a table isn't a float: its caption is a row,
 * and the heading and the foot that every page repeats stand in front,
 * each closed by a command. The grid shows the table as one: its first
 * rows are the heading, its last rules the foot of the last page.
 */

import { readRows, rowEndAt, splitTop, type TableRows } from "@/lib/table-rows";
import type { TableGrid } from "@/lib/table-grid";

export interface LongTable {
  /** The caption's row, `\caption{…}\label{…}`; null without one. */
  caption: string | null;
  /** How many of the first rows are the heading. */
  head: number;
  /** The heading of the pages after the first: the same one, under
   *  `intro` (a line such as "Table 2, continued", or nothing), or one
   *  of its `own`. null when only the first page has a heading. */
  later: { intro: string } | { own: string } | null;
  /** The foot of every page but the last, as LaTeX; null without one. */
  foot: string | null;
  /** What the foot of the last page has under its rules; null when that
   *  page has no foot of its own. */
  lastFoot: string | null;
  /** The number of columns `later`, `foot` and `lastFoot` are for. */
  width: number;
}

const MARK = /^\\(endfirsthead|endhead|endfoot|endlastfoot)\b/;

/** The parts that end with one of the four commands, and the rest. */
function sections(body: string): { parts: Map<string, string>; rest: string } {
  const marks: string[] = [];
  const texts = splitTop(body, (at) => {
    const mark = MARK.exec(body.slice(at, at + 14));
    if (mark === null) return 0;
    marks.push(mark[1]);
    return mark[0].length;
  });
  return {
    parts: new Map(marks.map((mark, i) => [mark, texts[i]])),
    rest: texts[texts.length - 1],
  };
}

/** Take the caption's row off the top of a part. */
function takeCaption(text: string): { caption: string | null; rest: string } {
  const start = /^\s*/.exec(text)![0].length;
  if (!/^\\(?:caption|label)\b/.test(text.slice(start))) {
    return { caption: null, rest: text };
  }
  const caption = splitTop(text, (at) => rowEndAt(text, at)?.length ?? 0)[0];
  const end = rowEndAt(text, caption.length) ?? "";
  return { caption: caption.trim(), rest: text.slice(caption.length + end.length) };
}

/** The same LaTeX however it is spaced. */
const plain = (latex: string) => latex.replace(/\s+/g, " ").trim();

/** Read the body of a longtable or xltabular. */
export function readLong(body: string): TableRows & { long: Omit<LongTable, "width"> } {
  const { parts, rest } = sections(body);
  const first = parts.get("endfirsthead") ?? parts.get("endhead") ?? null;
  const top = takeCaption(first ?? rest);
  const head = first === null ? null : readRows(top.rest);
  const main = readRows(first === null ? top.rest : rest);
  const lastFoot = parts.get("endlastfoot");
  const last = lastFoot === undefined ? null : readRows(lastFoot);

  const rows = [...(head?.rows ?? []), ...main.rows];
  const rowEnds = [...(head?.rowEnds ?? []), ...main.rowEnds];
  // The rules under the heading and above the first row are one place.
  const rules = [
    ...(head?.rules ?? [[]]).map((list) => [...list]),
    ...main.rules.slice(1),
  ];
  rules[head?.rows.length ?? 0].push(...main.rules[0]);
  if (last !== null && last.rows.length === 0)
    rules[rows.length].push(...last.rules[0]);

  let later: LongTable["later"] = null;
  const again = parts.get("endhead");
  if (again !== undefined) {
    const same = plain(top.rest);
    later = { intro: "" };
    if (parts.has("endfirsthead") && plain(again) !== same) {
      // A comment runs to the end of its line, so that one stays as it is.
      later =
        same !== "" && plain(again).endsWith(same) && !/(?<!\\)%/.test(again)
          ? { intro: plain(again).slice(0, -same.length).trim() }
          : { own: again.trim() };
    }
  }
  return {
    rows,
    rowEnds,
    rules,
    long: {
      caption: top.caption,
      head: head?.rows.length ?? 0,
      later,
      foot: parts.get("endfoot")?.trim() ?? null,
      lastFoot:
        last === null ? null : last.rows.length === 0 ? "" : (lastFoot ?? "").trim(),
    },
  };
}

/** LaTeX of a heading or foot, on its own lines. */
const linesOf = (latex: string) =>
  latex
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

/** The lines between \begin and \end of a table that runs over pages.
 *  `rows` are the written rows. */
export function longLines(grid: TableGrid, long: LongTable, rows: string[]): string[] {
  const { head } = long;
  const closing = grid.rules[rows.length] ?? [];
  const heading = [
    ...rows
      .slice(0, head)
      .flatMap((row, r) => [
        ...(grid.rules[r] ?? []),
        /\\\\(?:\*|\s*\[[^\]]*\])*$|\\tabularnewline$/.test(row) ? row : `${row} \\\\`,
      ]),
    ...(head < rows.length ? (grid.rules[head] ?? []) : []),
  ];
  const lines: string[] = [];
  if (long.caption !== null) lines.push(`${long.caption} \\\\`);
  if (head > 0) {
    lines.push(...heading);
    if (long.later === null) lines.push("\\endfirsthead");
    else if ("own" in long.later) {
      lines.push("\\endfirsthead", ...linesOf(long.later.own), "\\endhead");
    } else if (long.caption !== null || long.later.intro !== "") {
      lines.push(
        "\\endfirsthead",
        ...linesOf(long.later.intro),
        ...heading,
        "\\endhead",
      );
    } else lines.push("\\endhead");
  }
  if (long.foot !== null) lines.push(...linesOf(long.foot), "\\endfoot");
  if (long.lastFoot !== null) {
    lines.push(...closing, ...linesOf(long.lastFoot), "\\endlastfoot");
  }
  rows.slice(head).forEach((row, i) => {
    if (i > 0 || head === 0) lines.push(...(grid.rules[head + i] ?? []));
    lines.push(row);
  });
  if (long.lastFoot === null) lines.push(...closing);
  return lines;
}

/** The headings and feet for another number of columns: a cell across
 *  the whole table stays that. */
export function columnsChanged(
  long: LongTable | null,
  width: number,
): LongTable | null {
  if (long === null || long.width === width) return long;
  const across = new RegExp(`\\\\multicolumn\\s*\\{\\s*${long.width}\\s*\\}`, "g");
  const widen = (latex: string) => latex.replace(across, `\\multicolumn{${width}}`);
  return {
    ...long,
    width,
    // One with a cell for each column has one too many or too few now.
    later:
      long.later === null
        ? null
        : { intro: "intro" in long.later ? widen(long.later.intro) : "" },
    foot: long.foot === null ? null : widen(long.foot),
    lastFoot: long.lastFoot === null ? null : widen(long.lastFoot),
  };
}

/** A foot that says the table goes on, under a rule like the table's. */
export function continuedFoot(text: string, rule: string, width: number): string {
  const row = `\\multicolumn{${width}}{r}{\\textit{${text}}} \\\\`;
  return rule === "" ? row : `${rule}\n${row}`;
}

/** The foot with the line above it changed to the table's new lines. */
export function footRule(foot: string, rule: string): string {
  const bare = foot.replace(/^(?:\s*\\(?:hline|midrule|bottomrule)\b)+\s*/, "");
  return rule === "" || bare === "" ? bare || rule : `${rule}\n${bare}`;
}
