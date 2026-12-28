/**
 * One column of a table's spec: how its text lines up and how wide it
 * is. A column is as wide as its text (l, c, r), a share of the text
 * width (`p{0.22\linewidth}`), one of those that divide what is left
 * (tabularx's X), or a width someone wrote (`p{3cm}`). A column that
 * wraps carries its alignment in front: `>{\raggedright\arraybackslash}X`.
 */

import { group } from "@/lib/table-cells";

export type Align = "l" | "c" | "r";

export type ColumnWidth =
  /** As wide as its text. */
  | { kind: "text" }
  /** A share of the text width, from 0 to 1. */
  | { kind: "share"; share: number }
  /** An equal part of what the other columns leave (X). */
  | { kind: "rest" }
  /** Any other width, as written: `3cm`. */
  | { kind: "fixed"; length: string };

export interface ColumnSpec {
  /** null when the spec sets it in a way of its own. */
  align: Align | null;
  /** null for a column type the grid doesn't know. */
  width: ColumnWidth | null;
}

const PREFIX: Record<Align, string> = {
  l: "\\raggedright",
  c: "\\centering",
  r: "\\raggedleft",
};

/** `0.22\linewidth` as 0.22; null for any other length. */
function shareOf(length: string): number | null {
  const m = /^\s*(\d*\.?\d+)?\s*\\(?:linewidth|textwidth|columnwidth|hsize)\s*$/.exec(
    length,
  );
  if (m === null) return null;
  return m[1] === undefined ? 1 : Number(m[1]);
}

/** Read a column's spec text. */
export function readColumn(raw: string): ColumnSpec {
  if (/^[lcr]$/.test(raw)) return { align: raw as Align, width: { kind: "text" } };
  let at = 0;
  let align: Align | null = null;
  let plain = true;
  while (raw[at] === ">") {
    const arg = group(raw, at + 1);
    if (arg === null) return { align: null, width: null };
    const found = (Object.keys(PREFIX) as Align[]).find(
      (key) =>
        arg.inner.replace(/\\arraybackslash\b|\\hspace\{0pt\}|\s/g, "") === PREFIX[key],
    );
    if (found === undefined) plain = false;
    else align = found;
    at = arg.end;
  }
  if (!plain) align = null;
  const type = raw[at];
  if (type === "X") return { align, width: { kind: "rest" } };
  if (type === "p" || type === "m" || type === "b") {
    const arg = group(raw, at + 1);
    if (arg === null) return { align, width: null };
    const share = shareOf(arg.inner);
    return {
      align,
      width:
        share === null
          ? { kind: "fixed", length: arg.inner.trim() }
          : { kind: "share", share },
    };
  }
  if (/^[lcr]$/.test(type ?? "")) return { align: null, width: { kind: "text" } };
  return { align: null, width: null };
}

/** The spec for a column that wraps, or a plain letter for one that doesn't. */
export function writeColumn(align: Align, width: ColumnWidth): string {
  const prefix = `>{${PREFIX[align]}\\arraybackslash}`;
  switch (width.kind) {
    case "text":
      return align;
    case "rest":
      return `${prefix}X`;
    case "share":
      return `${prefix}p{${Number(width.share.toFixed(3))}\\linewidth}`;
    case "fixed":
      return `${prefix}p{${width.length}}`;
  }
}

/** Whether a column breaks its text over lines. */
export function wraps(raw: string): boolean {
  const { width } = readColumn(raw);
  return width !== null && width.kind !== "text";
}
