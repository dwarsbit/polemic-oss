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
export interface PlotBlock {
  id: string;
  kind: "plot";
  /** Functions as LaTeX: T(t), x² − 4, or y = 2x. */
  curves: string[];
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
  x: { range: null, label: "" },
  y: { range: null, label: "" },
  sliders: [],
  of,
  point: null,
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
