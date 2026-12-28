// Checks a sheet that comes from outside: a file, a link someone sent, a picture that holds its
// sheet, or what an older version kept.

import {
  ASKS,
  FITS,
  MAX_TEX,
  MOST_ROWS,
  mathBlock,
  newId,
  type Ask,
  type Axis,
  type Block,
  type Extra,
  type Shade,
  type Sheet,
  type Slider,
  type Table,
} from "./model.js";

type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const list = (value: unknown, most: number): unknown[] =>
  Array.isArray(value) ? value.slice(0, most) : [];

const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.slice(0, most) : "";

/** Text on one line. */
const line = (value: unknown, most: number): string =>
  text(value, most).replace(/[\p{Cc}\u2028\u2029]/gu, " ");

/** A size nobody plots beyond, and that never becomes Infinity on the way. */
const HUGE = 1e12;
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= HUGE
    ? value
    : null;

const NAME = /^[A-Za-z]\w{0,30}$/;
const MOST_BLOCKS = 500;

/** The sheet, or null when it isn't one. What doesn't fit in it is left out. */
export function readSheet(value: unknown): Sheet | null {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.blocks))
    return null;
  const seen = new Set<string>();
  const blocks = list(value.blocks, MOST_BLOCKS).flatMap((one): Block[] => {
    const block = readBlock(one);
    if (!block) return [];
    if (seen.has(block.id)) block.id = newId();
    seen.add(block.id);
    return [block];
  });
  return {
    version: 1,
    id: newId(),
    name: line(value.name, 120),
    blocks: blocks.length ? blocks : [mathBlock()],
  };
}

function readBlock(value: unknown): Block | null {
  if (!isRecord(value)) return null;
  const id =
    typeof value.id === "string" && /^\w{1,40}$/.test(value.id) ? value.id : newId();
  switch (value.kind) {
    case "text":
      return { id, kind: "text", text: text(value.text, 20_000) };
    case "math":
      return {
        id,
        kind: "math",
        tex: line(value.tex, MAX_TEX),
        ask: readAsk(value.ask),
      };
    case "check": {
      const lines = list(value.lines, 200).map((one) => line(one, MAX_TEX));
      return { id, kind: "check", lines: lines.length ? lines : [""] };
    }
    case "plot": {
      const curves = list(value.curves, 8).map((one) => line(one, MAX_TEX));
      const table = readTable(value.table);
      return {
        id,
        kind: "plot",
        curves: curves.length || table ? curves : [""],
        table,
        extras: list(value.extras, 8).map(readExtra),
        x: readAxis(value.x),
        y: readAxis(value.y),
        sliders: list(value.sliders, 12).flatMap(readSlider),
        of: typeof value.of === "string" ? value.of.slice(0, 40) : null,
        point: number(value.point),
      };
    }
    default:
      return null;
  }
}

function readAsk(value: unknown): Ask | null {
  if (!isRecord(value)) return null;
  const what = ASKS.find((one) => one === value.do);
  if (!what) return null;
  return typeof value.name === "string" && NAME.test(value.name)
    ? { do: what, name: value.name }
    : { do: what };
}

function readRange(value: unknown): [number, number] | null {
  const [from, to] = list(value, 2).map(number);
  return from != null && to != null && from < to ? [from, to] : null;
}

const readExtra = (value: unknown, own: number): Extra => ({
  range: isRecord(value) ? readRange(value.range) : null,
  shade: isRecord(value) ? readShade(value.shade, own) : null,
});

/** A shade down to a curve that isn't there is only not drawn. */
function readShade(value: unknown, own: number): Shade | null {
  if (!isRecord(value)) return null;
  const ends = readRange([value.from, value.till]);
  if (!ends) return null;
  const to = value.to;
  if (
    to !== null &&
    !(Number.isInteger(to) && (to as number) >= 0 && (to as number) < 8)
  )
    return null;
  return to === own ? null : { to: to as number | null, from: ends[0], till: ends[1] };
}

const isName = (value: unknown): value is string =>
  typeof value === "string" && NAME.test(value);

function readTable(value: unknown): Table | null {
  if (!isRecord(value)) return null;
  const { x, y, fit } = value;
  const kind = isRecord(fit) && FITS.find((one) => one === fit.kind);
  return {
    x: isName(x) ? x : "x",
    y: isName(y) ? y : "y",
    rows: list(value.rows, MOST_ROWS).map((row) => {
      const [a, b] = list(row, 2).map((cell) => line(cell, 40));
      return [a ?? "", b ?? ""];
    }),
    fit:
      isRecord(fit) && kind
        ? {
            kind,
            tex: line(fit.tex, MAX_TEX),
            start: Object.fromEntries(
              Object.entries(isRecord(fit.start) ? fit.start : {})
                .slice(0, 20)
                .filter(([name, at]) => isName(name) && number(at) !== null),
            ) as Record<string, number>,
          }
        : null,
  };
}

function readAxis(value: unknown): Axis {
  if (!isRecord(value)) return { range: null, label: "" };
  return {
    range: readRange(value.range),
    label: line(value.label, 60),
  };
}

function readSlider(value: unknown): Slider[] {
  if (!isRecord(value) || typeof value.name !== "string" || !NAME.test(value.name))
    return [];
  const [from, to, at] = [value.from, value.to, value.at].map(number);
  if (from === null || to === null || at === null || from >= to) return [];
  return [{ name: value.name, from, to, at: Math.min(to, Math.max(from, at)) }];
}
