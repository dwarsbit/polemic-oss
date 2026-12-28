/**
 * Tables that don't fit the page, from the last compile. LaTeX reports
 * the lines of what sticks out; the table those lines belong to is kept
 * by its source, so the note about it goes as soon as the table changes
 * and stays when the text around it does.
 */

import { isLongTable } from "@/lib/table-float";
import { formatNumber, t } from "@scholarkit/i18n";
import type { CompileIssue, OverfullBox } from "@/lib/tauri";

export interface TableProblem {
  file: string;
  /** The line of its \begin, from 1. */
  line: number;
  /** The table's whole source, as it was compiled. */
  src: string;
  /** Points past the edge of the text; null when it fits. */
  wide: number | null;
  /** Points past the bottom of the page; null when it fits. */
  tall: number | null;
}

/** Less than this doesn't show on paper. */
const VISIBLE_POINTS = 3;

const TABLE_ENV =
  /\\begin\{(table\*?|sidewaystable\*?|longtable|xltabular|landscape|small|footnotesize|scriptsize)\}/g;

interface TableBlock {
  src: string;
  from: number;
  to: number;
}

/** The tables of a source, with their first and last line. */
export function tableBlocks(source: string): TableBlock[] {
  const blocks: TableBlock[] = [];
  let last = 0;
  let line = 1;
  const lineAt = (offset: number) => {
    for (; last < offset; last++) if (source[last] === "\n") line++;
    return line;
  };
  let end = 0;
  for (const match of source.matchAll(TABLE_ENV)) {
    if (match.index < end) continue;
    // One that is commented out isn't there.
    const lineStart = source.lastIndexOf("\n", match.index) + 1;
    if (/(?<!\\)%/.test(source.slice(lineStart, match.index))) continue;
    const tag = `\\end{${match[1]}}`;
    const at = source.indexOf(tag, match.index);
    if (at === -1) continue;
    const src = source.slice(match.index, at + tag.length);
    // A size or a page on its side can hold anything.
    if (!match[1].includes("table") && !isLongTable(src)) continue;
    end = at + tag.length;
    const from = lineAt(match.index);
    blocks.push({ src, from, to: lineAt(end) });
  }
  return blocks;
}

const TOO_TALL = /^LaTeX Warning: Float too large for page by ([\d.]+)pt/;

/** The tables that don't fit. `textOf` gives a file as it was compiled. */
export async function findTableProblems(
  overfull: OverfullBox[],
  issues: CompileIssue[],
  textOf: (file: string) => Promise<string | null>,
): Promise<TableProblem[]> {
  const places = [
    ...overfull
      .filter((box) => box.points >= VISIBLE_POINTS)
      .map((box) => ({ ...box, wide: box.points, tall: null })),
    ...issues.flatMap((issue) => {
      const points = TOO_TALL.exec(issue.message)?.[1];
      if (points === undefined || issue.file === null || issue.line === null) return [];
      return [
        {
          file: issue.file,
          from: issue.line,
          to: issue.line,
          wide: null,
          tall: Number(points),
        },
      ];
    }),
  ];
  const blocks = new Map<string, TableBlock[]>();
  const found = new Map<string, TableProblem>();
  for (const place of places) {
    if (!blocks.has(place.file)) {
      const text = await textOf(place.file);
      blocks.set(place.file, text === null ? [] : tableBlocks(text));
    }
    const block = blocks
      .get(place.file)!
      .find(({ from, to }) => place.from >= from && place.to <= to);
    if (block === undefined) continue;
    const key = `${place.file}:${block.from}`;
    const problem = found.get(key) ?? {
      file: place.file,
      line: block.from,
      src: block.src,
      wide: null,
      tall: null,
    };
    if (place.wide !== null) problem.wide = Math.max(problem.wide ?? 0, place.wide);
    if (place.tall !== null) problem.tall = Math.max(problem.tall ?? 0, place.tall);
    found.set(key, problem);
  }
  return [...found.values()];
}

/** The tables that are too wide, as warnings in the list of issues. */
export function wideTableIssues(problems: TableProblem[]): CompileIssue[] {
  return problems.flatMap((problem) =>
    problem.wide === null
      ? []
      : [
          {
            severity: "warning",
            file: problem.file,
            line: problem.line,
            message: `Overfull \\hbox (${problem.wide}pt too wide) in a table`,
            detail: [],
          },
        ],
  );
}

/** TeX's points as a length on paper: `4 mm`, `1.8 cm`, `18 cm`. */
export function paperLength(points: number): string {
  const mm = (points * 25.4) / 72.27;
  if (mm < 10) return t("{n} mm", { n: formatNumber(Math.max(1, Math.round(mm))) });
  return t("{n} cm", {
    n: formatNumber(mm / 10, { maximumFractionDigits: mm < 100 ? 1 : 0 }),
  });
}
