/**
 * One table cell's LaTeX read as a span: `\multicolumn{n}{spec}{…}`,
 * `\multirow{k}{width}{…}`, both nested, or a plain cell. The pieces a
 * span does not change (the multicolumn spec, multirow's options and
 * width) are kept, so a cell writes back as it was read.
 */

/** The index of the brace closing the one at `open`, or -1. */
function closeBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}

/** The {…} group at `at` (after optional whitespace): its text and end. */
export function group(text: string, at: number): { inner: string; end: number } | null {
  let i = at;
  while (i < text.length && /\s/.test(text[i])) i++;
  if (text[i] !== "{") return null;
  const close = closeBrace(text, i);
  if (close === -1) return null;
  return { inner: text.slice(i + 1, close), end: close + 1 };
}

/** The […] option at `at` (after optional whitespace), if any. */
function option(text: string, at: number): { text: string; end: number } | null {
  const m = /^\s*\[[^\]]*\]/.exec(text.slice(at));
  return m === null ? null : { text: m[0].trim(), end: at + m[0].length };
}

/** \multirow's pieces besides its row count and text. */
export interface MultirowParts {
  /** `[vpos]` before the row count, or "". */
  before: string;
  /** `[bigstruts]` between the row count and the width, or "". */
  between: string;
  /** The width argument: `*`, `=`, `3cm`. */
  width: string;
  /** `[vmove]` before the text, or "". */
  after: string;
}

export interface Cell {
  /** Columns the cell spans (1 for a plain cell). */
  cols: number;
  /** Rows the cell spans (1 without \multirow). */
  rows: number;
  /** The \multicolumn's column spec; null when there is no \multicolumn. */
  colSpec: string | null;
  /** The \multirow's other arguments; null when there is no \multirow. */
  multirow: MultirowParts | null;
  /** The text inside the wrappers, as LaTeX. */
  content: string;
}

/** Read `\multirow…{text}` at the start of `text` (the whole of it). */
function readMultirow(
  text: string,
): { rows: number; parts: MultirowParts; content: string } | null {
  const head = /^\\multirow\b/.exec(text);
  if (head === null) return null;
  let at = head[0].length;
  const before = option(text, at);
  if (before !== null) at = before.end;
  const count = group(text, at);
  if (count === null || !/^\s*\d+\s*$/.test(count.inner)) return null;
  at = count.end;
  const between = option(text, at);
  if (between !== null) at = between.end;
  const width = group(text, at);
  if (width === null) return null;
  at = width.end;
  const after = option(text, at);
  if (after !== null) at = after.end;
  const body = group(text, at);
  if (body === null || text.slice(body.end).trim() !== "") return null;
  return {
    rows: Math.max(1, Number(count.inner.trim())),
    parts: {
      before: before?.text ?? "",
      between: between?.text ?? "",
      width: width.inner,
      after: after?.text ?? "",
    },
    content: body.inner.trim(),
  };
}

/** Read one cell's LaTeX; a cell the reader does not follow is plain. */
export function parseCell(raw: string): Cell {
  const text = raw.trim();
  const plain: Cell = {
    cols: 1,
    rows: 1,
    colSpec: null,
    multirow: null,
    content: text,
  };
  const mc = /^\\multicolumn\b/.exec(text);
  if (mc !== null) {
    const count = group(text, mc[0].length);
    if (count === null || !/^\s*\d+\s*$/.test(count.inner)) return plain;
    const spec = group(text, count.end);
    if (spec === null) return plain;
    const body = group(text, spec.end);
    if (body === null || text.slice(body.end).trim() !== "") return plain;
    const inner = body.inner.trim();
    const mr = readMultirow(inner);
    return {
      cols: Math.max(1, Number(count.inner.trim())),
      rows: mr?.rows ?? 1,
      colSpec: spec.inner,
      multirow: mr?.parts ?? null,
      content: mr?.content ?? inner,
    };
  }
  const mr = readMultirow(text);
  if (mr !== null) {
    return {
      cols: 1,
      rows: mr.rows,
      colSpec: null,
      multirow: mr.parts,
      content: mr.content,
    };
  }
  return plain;
}

/** Write a cell back as LaTeX. A span of one row or column loses its
 *  wrapper unless it carried one of its own (a lone \multicolumn{1}
 *  that changes a cell's alignment stays). */
export function buildCell(cell: Cell): string {
  let text = cell.content;
  if (cell.rows > 1 && cell.multirow === null) {
    text = `\\multirow{${cell.rows}}{*}{${text}}`;
  } else if (cell.multirow !== null && cell.rows > 1) {
    const m = cell.multirow;
    text = `\\multirow${m.before}{${cell.rows}}${m.between}{${m.width}}${m.after}{${text}}`;
  }
  if (cell.colSpec !== null || cell.cols > 1) {
    text = `\\multicolumn{${cell.cols}}{${cell.colSpec ?? "c"}}{${text}}`;
  }
  return text;
}

/** The cell with new text, its wrappers kept. */
export function withContent(raw: string, content: string): string {
  const cell = parseCell(raw);
  if (cell.cols === 1 && cell.rows === 1 && cell.colSpec === null) return content;
  return buildCell({ ...cell, content });
}
