/**
 * A table float's source (`\begin{table}…\end{table}`) as the Visual
 * face edits it: the tabular inside, the caption and the label.
 */

import { group } from "@/lib/table-cells";
import { parseTable, tableAt, type TableGrid } from "@/lib/table-grid";

/** The first table in a float's source the grid understands. */
export function tableIn(
  src: string,
): { from: number; to: number; grid: TableGrid } | null {
  const at = src.search(/\\begin\{(tabular\*?|tabularx|array)\}/);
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
  const at = src.search(/\\begin\{(tabular\*?|tabularx|array)\}/);
  if (at === -1) return src;
  const lineStart = src.lastIndexOf("\n", at - 1) + 1;
  const indent = indentAt(src, at);
  return `${src.slice(0, lineStart)}${indent}\\caption{}\n${src.slice(lineStart)}`;
}

/** Take the caption out, with its line when it stands alone. */
export function removeCaption(src: string): string {
  const caption = findCaption(src);
  if (caption === null) return src;
  const lineStart = src.lastIndexOf("\n", caption.start - 1) + 1;
  const lineEnd = src.indexOf("\n", caption.end);
  const before = src.slice(lineStart, caption.start);
  const after = src.slice(caption.end, lineEnd === -1 ? src.length : lineEnd);
  if (before.trim() === "" && after.trim() === "" && lineEnd !== -1) {
    return src.slice(0, lineStart) + src.slice(lineEnd + 1);
  }
  return src.slice(0, caption.start) + src.slice(caption.end);
}
