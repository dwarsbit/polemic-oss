// The documents: a sheet of text, formulas, plots and work to check.

/** What to do with a line, when someone picks it from the list. */
export const ASKS = [
  "solve",
  "calculate",
  "simplify",
  "expand",
  "factor",
  "derive",
  "integrate",
  "series",
  "equal",
  "determinant",
  "inverse",
  "eigenvalues",
  "reduce",
] as const;
export type Ask = { do: (typeof ASKS)[number]; name?: string };

/** The longest formula read. */
export const MAX_TEX = 2000;

export interface TextBlock {
  id: string;
  kind: "text";
  text: string;
}
export interface MathBlock {
  id: string;
  kind: "math";
  tex: string;
  /** What to do with it. Null lets the formula itself say. */
  ask: Ask | null;
}
/** One axis: null picks a range that shows the curves. */
export interface Axis {
  range: [from: number, to: number] | null;
  /** What it counts, such as minutes. */
  label: string;
}
export interface Slider {
  name: string;
  from: number;
  to: number;
  at: number;
}
/** What else is set for one of the curves. */
export interface Extra {
  /** Where the name of a path starts and ends, such as t from 0 to 2π. Null leaves it to us. */
  range: [from: number, to: number] | null;
  shade: Shade | null;
}
/** The area between a curve and the axis or another curve. */
export interface Shade {
  /** The place of the other curve; null for the axis. */
  to: number | null;
  from: number;
  till: number;
}
export const FITS = ["line", "parabola", "exponential", "power", "own"] as const;
/** Measured points, and the curve that lies closest to them. */
export interface Table {
  /** What the two columns are called: t and T. */
  x: string;
  y: string;
  /** As they were typed, so that 88.0 stays 88.0. */
  rows: Array<[x: string, y: string]>;
  fit: {
    kind: (typeof FITS)[number];
    /** Someone's own formula, such as a e^(−kt) + c, whose letters are found. */
    tex: string;
    /** Where to start looking for them, when it doesn't find them by itself. */
    start: Record<string, number>;
  } | null;
}
export const MOST_ROWS = 200;

export interface PlotBlock {
  id: string;
  kind: "plot";
  /** Functions as LaTeX: T(t), x² − 4, or y = 2x. */
  curves: string[];
  table: Table | null;
  /** By the place of the curve. A curve beyond the end has nothing set. */
  extras: Extra[];
  x: Axis;
  y: Axis;
  /** For the names in the curves that have no value. */
  sliders: Slider[];
  /** The line whose solutions are marked. */
  of: string | null;
  /** Where the point stands that moves along the first curve; null puts it on the solution. */
  point: number | null;
}
export interface CheckBlock {
  id: string;
  kind: "check";
  /** The first line is given; each other line has to follow from the one before it. */
  lines: string[];
}
export type Block = TextBlock | MathBlock | PlotBlock | CheckBlock;

export interface Sheet {
  version: 1;
  id: string;
  name: string;
  blocks: Block[];
}

export const newId = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const textBlock = (text = ""): TextBlock => ({
  id: newId(),
  kind: "text",
  text,
});
export const mathBlock = (tex = "", ask: Ask | null = null): MathBlock => ({
  id: newId(),
  kind: "math",
  tex,
  ask,
});
export const plotBlock = (
  curves: string[] = [""],
  of: string | null = null,
): PlotBlock => ({
  id: newId(),
  kind: "plot",
  curves,
  table: null,
  extras: [],
  x: { range: null, label: "" },
  y: { range: null, label: "" },
  sliders: [],
  of,
  point: null,
});
const NOTHING_SET: Extra = { range: null, shade: null };
export const extraOf = (block: PlotBlock, curve: number): Extra =>
  block.extras[curve] ?? NOTHING_SET;

/** What a plot is without one of its curves. A shade down to that curve goes with it. */
export const withoutCurve = (
  { curves, extras }: PlotBlock,
  gone: number,
): Pick<PlotBlock, "curves" | "extras"> => ({
  curves: curves.filter((_, n) => n !== gone),
  extras: extras
    .filter((_, n) => n !== gone)
    .map((extra) => {
      const to = extra.shade?.to ?? null;
      if (!extra.shade || to === null || to < gone) return extra;
      return { ...extra, shade: to === gone ? null : { ...extra.shade, to: to - 1 } };
    }),
});

export const checkBlock = (lines: string[] = [""]): CheckBlock => ({
  id: newId(),
  kind: "check",
  lines,
});
export const newSheet = (name: string, blocks: Block[] = [mathBlock()]): Sheet => ({
  version: 1,
  id: newId(),
  name,
  blocks,
});

/** The numbers beside the formulas, counted from 1. Text and plots have none. */
export function lineNumbers(blocks: Block[]): Map<string, number> {
  const numbers = new Map<string, number>();
  let next = 1;
  for (const block of blocks) {
    if (block.kind === "math") numbers.set(block.id, next++);
    // Work to check counts its own lines.
  }
  return numbers;
}

/** Whether a sheet is one piece of work to check, with at most text and plots around it. */
export const isWork = (sheet: Sheet): boolean => {
  const main = sheet.blocks.filter(({ kind }) => kind !== "text" && kind !== "plot");
  return main.length === 1 && main[0].kind === "check";
};
