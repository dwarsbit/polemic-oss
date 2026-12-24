// Turns curves into a picture: which part of the axes shows them, where the lines run, and the
// numbers along the sides. The page, SVG and PDF all draw the same picture.

import type { Curve } from "./curve";
import { compile, evaluate } from "./evaluate";
import type { PlotBlock, Slider } from "./model";
import { wideOf } from "./times";
import { hasHead, head, isBranch, names, parts, type Tree } from "./tree";

export interface Point {
  x: number;
  y: number;
}
export interface Tick {
  at: number;
  label: string;
}
export interface PlotLine {
  /** Which of the block's curves it is, for its color. */
  curve: number;
  /** A constant is drawn as a dashed line: a level that another curve meets or nears. */
  dashed: boolean;
  /** One piece for each stretch without a gap, in pixels. */
  pieces: Point[][];
}
export interface PlotMark {
  at: Point;
  label: string;
  /** Left of the point where there is no room on its right. */
  left: boolean;
}
export interface Picture {
  width: number;
  height: number;
  /** Where the curves are drawn. */
  area: { left: number; top: number; right: number; bottom: number };
  x: { from: number; to: number; ticks: Tick[]; label: string };
  y: { from: number; to: number; ticks: Tick[]; label: string };
  /** Where the other axis crosses, when 0 is in sight. */
  zero: { x: number | null; y: number | null };
  lines: PlotLine[];
  marks: PlotMark[];
  /** One along x is as long as one along y, so that a circle is round. */
  equal: boolean;
  toX: (x: number) => number;
  toY: (y: number) => number;
  /** Only in a file, where nothing else says which curve is which. */
  legend?: LegendName[];
}

/** A formula as an outline, in parts of the text's size, its letters standing at 0, 0. */
export interface Outline {
  path: ReadonlyArray<readonly [string, ...number[]]>;
  width: number;
  up: number;
  down: number;
}
/** Sets a formula; null for one it can't set. */
export type Setter = (tex: string) => Outline | null;

export interface LegendName {
  curve: number;
  dashed: boolean;
  /** Where the letters of its name stand. */
  at: Point;
  size: number;
  /** Text when it can't be set as a formula. */
  name: Outline | string;
}

type Shown = Extract<Curve, { kind: "curve" }>;
const isShown = (curve: Curve | null): curve is Shown => curve?.kind === "curve";

/** The two sides of an equation as they were written. */
export function sidesOf(tex: string): [string, string] | null {
  let depth = 0;
  for (let at = 0; at < tex.length; at++) {
    const sign = tex[at];
    if ("{([".includes(sign)) depth++;
    else if ("})]".includes(sign)) depth--;
    else if (sign === "=" && depth === 0) {
      const sides: [string, string] = [
        tex.slice(0, at).trim(),
        tex.slice(at + 1).trim(),
      ];
      return sides.every(Boolean) && !/[<>]|\\[lg]eq?\b|=/.test(sides[1])
        ? sides
        : null;
    }
  }
  return null;
}

/** The names that r counts in when it goes around a point. */
export const ANGLES = ["theta", "phi", "varphi"];

/**
 * Which way a curve runs: up from the axis, as most do, sideways, as x = 2 and x = y² do, or
 * around a point, as r = 1 + cos θ does. `along` is what the plot has along its axis.
 */
function wayOf({ by, of }: Shown, along: string | null): "up" | "sideways" | "around" {
  if (of === "r" && (by === null ? along === null : ANGLES.includes(by)))
    return "around";
  return of !== null && (by === null ? of === (along ?? "x") : of === "x" && by === "y")
    ? "sideways"
    : "up";
}

/** The name along the axis: that of the first curve that runs up from one. */
export const alongOf = (curves: (Curve | null)[]): string | null =>
  curves
    .filter(isShown)
    .find((curve) => curve.by !== null && wayOf(curve, null) === "up")?.by ?? null;
export const axisOf = (curves: (Curve | null)[]): string => alongOf(curves) ?? "x";

const FIRST: Omit<Slider, "name"> = { from: -5, to: 5, at: 1 };

/** A slider for each name without a value, with what someone set before. */
export function slidersOf(block: PlotBlock, curves: (Curve | null)[]): Slider[] {
  const free = [...new Set(curves.filter(isShown).flatMap((curve) => curve.free))];
  return free.map(
    (name) => block.sliders.find((one) => one.name === name) ?? { name, ...FIRST },
  );
}

/** Each curve as a function of what runs along it. */
function runs(block: PlotBlock, curves: (Curve | null)[]) {
  const values = Object.fromEntries(
    slidersOf(block, curves).map(({ name, at }) => [name, at]),
  );
  const along = alongOf(curves);
  return curves.map((curve) => {
    if (!isShown(curve)) return null;
    const run = compile(curve.tree);
    const { by } = curve;
    const way = wayOf(curve, along);
    return {
      way,
      flat: by === null && way !== "around",
      waves: way === "up" && by !== null && isWave(curve.tree, by),
      at: (x: number) => run(by === null ? values : { ...values, [by]: x }),
    };
  });
}

/** sin x and the like, which read best against π. */
const isWave = (tree: Tree, by: string): boolean =>
  isBranch(tree) &&
  ((["Sin", "Cos", "Tan", "Cot", "Sec", "Csc"].includes(tree[0]) &&
    names(tree[1]).includes(by) &&
    !hasHead(tree[1], "Power", "Divide")) ||
    parts(tree).some((part) => isWave(part, by)));

/** 1, 2, 2.5 or 5 times a power of ten: the round number at or above a size. */
function roundUp(size: number): number {
  if (!(size > 0) || !Number.isFinite(size)) return 1;
  const power = 10 ** Math.floor(Math.log10(size));
  return [1, 2, 2.5, 5, 10]
    .map((one) => one * power)
    .find((one) => one >= size * (1 - 1e-9))!;
}

/** Round numbers around a stretch, about as many as fit. */
function around(from: number, to: number, count: number): [number, number] {
  const step = roundUp((to - from) / count);
  return [Math.floor(from / step + 1e-9) * step, Math.ceil(to / step - 1e-9) * step];
}

function rangeX(
  block: PlotBlock,
  own: ReturnType<typeof runs>,
  marks: number[],
): [number, number] {
  if (block.x.range) return block.x.range;
  const [from, to] = rangeUp(own, marks);
  // An upright line belongs in sight too.
  const beyond = own
    .flatMap((one) => (one?.way === "sideways" && one.flat ? [one.at(0)] : []))
    .filter((x) => Number.isFinite(x) && (x <= from || x >= to));
  return beyond.length
    ? around(1.1 * Math.min(from, ...beyond), 1.1 * Math.max(to, ...beyond), 8)
    : [from, to];
}

function rangeUp(own: ReturnType<typeof runs>, marks: number[]): [number, number] {
  const waves = own.some((one) => one?.waves);
  if (marks.length === 0) return waves ? [-2 * Math.PI, 2 * Math.PI] : [-10, 10];
  const [low, high] = [Math.min(0, ...marks), Math.max(0, ...marks)];
  if (waves && high - low <= 4 * Math.PI) {
    const turns = Math.max(1, Math.ceil(Math.max(-low, high) / (2 * Math.PI)));
    return [-2 * Math.PI * turns, 2 * Math.PI * turns];
  }
  const size = high - low || 5;
  // All solutions on one side of 0, for something such as time: 0 is the start.
  if (low === 0 && own.some((one) => one && !Number.isFinite(one.at(-size))))
    return around(0, size * 2.4, 4);
  if (low === 0 && size > 8) return around(0, size * 2.4, 4);
  return around(low - size * 0.6, high + size * 0.6, 8);
}

/** The lowest and highest that show what a curve does; empty when it has no values. */
function spreadOf(values: number[]): [] | [low: number, high: number] {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const part = (share: number) => sorted[Math.round(share * (sorted.length - 1))];
  const [low, high, q1, q9] = [part(0), part(1), part(0.1), part(0.9)];
  const body = q9 - q1;
  // Far beyond the rest: a pole, or a power that runs away.
  return [
    body > 0 && low < q1 - 3 * body ? q1 - body / 2 : low,
    body > 0 && high > q9 + 3 * body ? q9 + body / 2 : high,
  ];
}

const TURN = 2 * Math.PI;

/** How many turns a curve around a point takes until it starts again; 3 when it never does. */
function turnsOf(r: (angle: number) => number): number {
  const spots = [0.3, 1.1, 1.9, 2.7, 3.8, 4.6, 5.7];
  const same = (a: number, b: number) =>
    !Number.isFinite(a) || Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a));
  for (let turns = 1; turns <= 6; turns++)
    if (spots.every((at) => same(r(at), r(at + turns * TURN)))) return turns;
  return 3;
}

/** The places a curve around a point goes through. */
function circled(r: (angle: number) => number): Point[] {
  const count = SAMPLES * 2 * turnsOf(r);
  return Array.from({ length: count + 1 }, (_, n) => {
    const angle = (n * TURN) / (SAMPLES * 2);
    const far = r(angle);
    return { x: far * Math.cos(angle), y: far * Math.sin(angle) };
  });
}

/**
 * What shows curves that go around a point, with x and y counted equally large, or a circle would
 * look flat. `shape` is how much wider than high the picture is.
 */
function rangesAround(
  block: PlotBlock,
  points: Point[],
  [across, up]: [across: [number, number], up: [number, number]] | [null, null],
  shape: number,
): { x: [number, number]; y: [number, number] } {
  const { range: x } = block.x;
  const { range: y } = block.y;
  if (x && y) return { x, y };
  const reach = (along: "x" | "y", other: [number, number] | null) => {
    const all = [0, ...(other ?? []), ...spreadOf(points.map((one) => one[along]))];
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const room = 0.06 * (high - low || 1);
    return [low - room, high + room];
  };
  const [ownX, ownY] = [x ?? reach("x", across), y ?? reach("y", up)];
  const [wide, high] = [ownX[1] - ownX[0], ownY[1] - ownY[0]];
  const size = x ? wide / shape : y ? high : Math.max(high, wide / shape);
  const middle = ([from, to]: number[], half: number): [number, number] => [
    (from + to) / 2 - half,
    (from + to) / 2 + half,
  ];
  return { x: x ?? middle(ownX, (size * shape) / 2), y: y ?? middle(ownY, size / 2) };
}

/** The heights that show what the curves do: a pole doesn't push everything else flat. */
function rangeY(
  block: PlotBlock,
  own: ReturnType<typeof runs>,
  [from, to]: [number, number],
  marks: number[],
): [number, number] {
  if (block.y.range) return block.y.range;
  const seen: number[] = [];
  const met = marks
    .flatMap((x) => own.map((one) => (one?.way === "up" ? one.at(x) : NaN)))
    .filter(Number.isFinite);
  for (const one of own) {
    if (one?.way !== "up") continue;
    const heights: number[] = [];
    for (let n = 0; n <= 400; n++) heights.push(one.at(from + ((to - from) * n) / 400));
    seen.push(...spreadOf(heights));
  }
  if (seen.length === 0) return [-10, 10];
  seen.push(...met);
  let [low, high] = [Math.min(...seen), Math.max(...seen)];
  // Growth that leaves the point where the curves meet flat on the axis.
  const meet = Math.max(...met);
  if (low >= 0 && meet > 0 && high > 25 * meet) high = 2.5 * meet;
  const size = high - low;
  if (size < 1e-9 * Math.max(1, Math.abs(high)))
    return [low - 1, high + 1].map((y) => Math.round(y * 10) / 10) as [number, number];
  // The axis itself, unless the curves are far from it.
  if (low > 0 && low < size * 1.5) low = 0;
  if (high < 0 && -high < size * 1.5) high = 0;
  const [bottom, top] = around(low, high, 5);
  // A curve that touches the edge looks cut off.
  const room = (high - low) * 0.04;
  const step = roundUp((high - low) / 5);
  return [
    low !== 0 && low - bottom < room ? bottom - step : bottom,
    high !== 0 && top - high < room ? top + step : top,
  ];
}

export function ticksOf(from: number, to: number, count: number): Tick[] {
  const step = roundUp((to - from) / count);
  const digits = Math.max(
    0,
    -Math.floor(Math.log10(step) + 1e-9) +
      (/^25/.test(String(step).replace(/[0.]/g, "")) ? 1 : 0),
  );
  const found: Tick[] = [];
  for (let n = Math.ceil(from / step - 1e-9); n * step <= to + step * 1e-9; n++) {
    const at = n * step;
    found.push({ at, label: labelOf(at, digits) });
  }
  return found;
}

function labelOf(value: number, digits: number): string {
  if (value === 0) return "0";
  if (Math.abs(value) >= 1e6 || Math.abs(value) < 1e-4) {
    const [base, power] = value.toExponential(2).split("e");
    return `${Number(base)}e${Number(power)}`.replaceAll("-", "−");
  }
  return Number(value.toFixed(Math.min(10, digits)))
    .toString()
    .replace("-", "−");
}

/** −2π, −π, 0, π, 2π; halves when there is room for them. */
function turnTicks(from: number, to: number, count: number): Tick[] {
  const size = (to - from) / Math.PI;
  const step =
    [0.25, 0.5, 1, 2, 5, 10, 20, 50].find((one) => size / one <= count) ?? 100;
  const found: Tick[] = [];
  for (
    let n = Math.ceil(from / Math.PI / step - 1e-9);
    n * step <= to / Math.PI + 1e-9;
    n++
  ) {
    const quarters = Math.round(n * step * 4);
    const by = quarters % 4 === 0 ? 1 : quarters % 2 === 0 ? 2 : 4;
    const above = Math.abs((quarters * by) / 4);
    const text =
      above === 0 ? "0" : `${above === 1 ? "" : above}π${by === 1 ? "" : `/${by}`}`;
    found.push({ at: n * step * Math.PI, label: quarters < 0 ? `−${text}` : text });
  }
  return found;
}

/** A value beside a point: 14.2, not 14.176942. */
export function short(value: number, span: number): string {
  const digits = Math.min(8, Math.max(0, 2 - Math.floor(Math.log10(span || 1))));
  const text = Number(value.toFixed(digits)).toString();
  return text.replace("-", "−");
}

/** About as wide as the numbers beside the axis are. */
const LETTER = 7;
/** About what the numbers along the sides take. */
const EDGES = { across: 58, up: 42 };

export function picture(
  block: PlotBlock,
  curves: (Curve | null)[],
  marks: number[],
  { width, height }: { width: number; height: number },
): Picture {
  const own = runs(block, curves);
  const rounds = own.map((one) => (one?.way === "around" ? circled(one.at) : null));
  const round = rounds.flatMap((one) => one ?? []);
  let [x0, x1] = rangeX(block, own, block.x.range ? [] : marks);
  let [y0, y1] = rangeY(
    block,
    own,
    [x0, x1],
    marks.filter((x) => x >= x0 && x <= x1),
  );
  if (round.length) {
    const alone = own.every((one) => !one || one.way === "around");
    const { x, y } = rangesAround(
      block,
      round,
      alone
        ? [null, null]
        : [
            [x0, x1],
            [y0, y1],
          ],
      (width - EDGES.across) / (height - EDGES.up),
    );
    [[x0, x1], [y0, y1]] = [x, y];
  }
  const waves = own.some((one) => one?.waves);
  const yTicks = ticksOf(y0, y1, Math.max(3, Math.round(height / 52)));
  const widest = Math.max(...yTicks.map(({ label }) => label.length), 1);
  const area = {
    left: Math.max(38, 16 + widest * LETTER),
    top: block.y.label ? 30 : 14,
    right: width - 16,
    bottom: height - (block.x.label ? 44 : 28),
  };
  const toX = (x: number) =>
    area.left + ((x - x0) / (x1 - x0)) * (area.right - area.left);
  const toY = (y: number) =>
    area.bottom - ((y - y0) / (y1 - y0)) * (area.bottom - area.top);
  const count = Math.max(3, Math.round(width / 90));
  const lines = own.flatMap((one, curve): PlotLine[] =>
    one
      ? [
          {
            curve,
            dashed: one.flat && own.some((other) => other && !other.flat),
            pieces: (one.way === "up"
              ? traced(one.at, [x0, x1], [y0, y1])
              : one.way === "sideways"
                ? traced(one.at, [y0, y1], [x0, x1]).map((piece) =>
                    piece.map(({ x, y }) => ({ x: y, y: x })),
                  )
                : near(rounds[curve]!, [x0, x1], [y0, y1])
            ).map((piece) => piece.map(({ x, y }) => ({ x: toX(x), y: toY(y) }))),
          },
        ]
      : [],
  );
  const up = own.filter((one) => one?.way === "up");
  const first = up.find((one) => !one?.flat) ?? up[0];
  const points = block.point !== null ? [block.point] : marks;
  /** With the unit, for an axis that says it: “t (minutes)” or “t [s]”. */
  const said = (value: number, span: number, label: string) => {
    const unit = /[([]([^()[\]]+)[)\]]\s*$/.exec(label)?.[1];
    return unit ? `${short(value, span)} ${unit}` : short(value, span);
  };
  return {
    width,
    height,
    area,
    x: {
      from: x0,
      to: x1,
      ticks: waves ? turnTicks(x0, x1, count + 1) : ticksOf(x0, x1, count),
      label: block.x.label,
    },
    y: { from: y0, to: y1, ticks: yTicks, label: block.y.label },
    zero: {
      x: x0 <= 0 && x1 >= 0 ? toX(0) : null,
      y: y0 <= 0 && y1 >= 0 ? toY(0) : null,
    },
    lines,
    marks: points.flatMap((x): PlotMark[] => {
      const y = first ? first.at(x) : NaN;
      if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) return [];
      const at = { x: toX(x), y: toY(y) };
      const place = `${said(x, x1 - x0, block.x.label)}, ${said(y, y1 - y0, block.y.label)}`;
      const label = /[a-zµ°%]/i.test(place) ? place : `(${place})`;
      return [{ at, label, left: at.x + 14 + label.length * LETTER > area.right }];
    }),
    equal: round.length > 0 && !(block.x.range && block.y.range),
    toX,
    toY,
  };
}

const SAMPLES = 480;

/** The stretches of a curve between its gaps. */
function traced(
  f: (x: number) => number,
  [from, to]: [number, number],
  [low, high]: [number, number],
): Point[][] {
  const size = high - low;
  const pieces: Point[][] = [];
  let piece: Point[] = [];
  const end = () => {
    if (piece.length > 1) pieces.push(piece);
    piece = [];
  };
  /** Further out than this is only drawn to leave the picture in the right direction. */
  const clip = (y: number) => Math.min(high + size * 2, Math.max(low - size * 2, y));
  const add = (x: number, y: number) => piece.push({ x, y: clip(y) });
  let last = { x: from, y: f(from) };
  if (Number.isFinite(last.y)) add(last.x, last.y);
  for (let n = 1; n <= SAMPLES; n++) {
    const x = from + ((to - from) * n) / SAMPLES;
    const next = { x, y: f(x) };
    const [here, there] = [Number.isFinite(last.y), Number.isFinite(next.y)];
    if (here !== there) {
      // √x starts at 0 and not at the first place someone happened to look.
      const edge = edgeOf(f, here ? last.x : next.x, here ? next.x : last.x);
      if (here) {
        add(edge, f(edge));
        end();
      } else {
        end();
        add(edge, f(edge));
        add(next.x, next.y);
      }
    } else if (here) {
      if (Math.abs(next.y - last.y) > size / 200 && jumps(f, last, next)) {
        const [a, b] = closest(f, last, next);
        add(a.x, a.y);
        end();
        add(b.x, b.y);
      }
      add(next.x, next.y);
    }
    last = next;
  }
  end();
  // Whatever stays outside the picture needs no line.
  return pieces.filter(
    (one) =>
      one.some(({ y }) => y >= low && y <= high) ||
      one.some(({ y }, n) => n > 0 && y > high !== one[n - 1].y > high),
  );
}

/** The stretches of a path that stay near the picture. */
function near(
  path: Point[],
  [left, right]: [number, number],
  [low, high]: [number, number],
): Point[][] {
  const [wide, tall] = [right - left, high - low];
  const isNear = ({ x, y }: Point) =>
    x > left - wide && x < right + wide && y > low - tall && y < high + tall;
  const pieces: Point[][] = [[]];
  for (const point of path)
    if (isNear(point)) pieces.at(-1)!.push(point);
    else if (pieces.at(-1)!.length) pieces.push([]);
  return pieces.filter((one) => one.length > 1);
}

/** The last place where f has a value, going from one that has to one that hasn't. */
function edgeOf(f: (x: number) => number, inside: number, outside: number): number {
  let [a, b] = [inside, outside];
  for (let n = 0; n < 40; n++) {
    const middle = (a + b) / 2;
    if (Number.isFinite(f(middle))) a = middle;
    else b = middle;
  }
  return a;
}

/** Whether a steep piece stays as steep however close you look: a jump, or a pole. */
function jumps(f: (x: number) => number, a: Point, b: Point): boolean {
  const [left, right] = closest(f, a, b);
  return !(Math.abs(right.y - left.y) < Math.abs(b.y - a.y) * 0.5);
}

function closest(f: (x: number) => number, a: Point, b: Point): [Point, Point] {
  let [left, right] = [a, b];
  for (let n = 0; n < 30; n++) {
    const x = (left.x + right.x) / 2;
    const y = f(x);
    if (!Number.isFinite(y)) return [left, { x: right.x, y: right.y }];
    const middle = { x, y };
    if (Math.abs(y - left.y) > Math.abs(right.y - y)) right = middle;
    else left = middle;
  }
  return [left, right];
}

/** Of a legend: how large its names are, the piece of line before each, and the room between. */
const NAMES = { size: 13, line: 18, gap: 7, between: 22, row: 8 };

/** The picture with a list of its curves under it, when there are several. */
export function withLegend(
  own: Picture,
  block: PlotBlock,
  curves: (Curve | null)[],
  set: Setter,
): Picture {
  if (own.lines.length < 2) return own;
  const rows: LegendName[][] = [[]];
  let x = own.area.left;
  for (const { curve, dashed } of own.lines) {
    const tex = block.curves[curve];
    const read = curves[curve];
    const name = set(tex) ?? ((isShown(read) && plainOf(read.tree)) || tex);
    const long = typeof name === "string" ? wideOf(name) : name.width;
    const wide = NAMES.line + NAMES.gap + long * NAMES.size;
    if (rows.at(-1)!.length && x + wide > own.area.right) {
      rows.push([]);
      x = own.area.left;
    }
    const at = { x: x + NAMES.line + NAMES.gap, y: 0 };
    rows.at(-1)!.push({ curve, dashed, name, at, size: NAMES.size });
    x += wide + NAMES.between;
  }
  let { height } = own;
  for (const row of rows) {
    const most = (part: "up" | "down", least: number) =>
      Math.max(
        ...row.map(({ name }) => (typeof name === "string" ? 0 : name[part])),
        least,
      ) * NAMES.size;
    const y = height + most("up", 0.75);
    for (const one of row) one.at.y = y;
    height = y + most("down", 0.25) + NAMES.row;
  }
  return { ...own, height: Math.ceil(height), legend: rows.flat() };
}

/** The piece of line before a name in a legend. */
export const legendLine = ({ at }: LegendName): Point[] => [
  { x: at.x - NAMES.gap - NAMES.line, y: at.y - 0.3 * NAMES.size },
  { x: at.x - NAMES.gap, y: at.y - 0.3 * NAMES.size },
];

/** The number a constant stands at, for the page's list of curves. */
export const heightOf = (curve: Curve | null): number | null =>
  isShown(curve) && curve.by === null && curve.free.length === 0
    ? evaluate(curve.tree)
    : null;

/** A short formula as plain text, to name a curve in a picture; null for one that needs LaTeX. */
export function plainOf(tree: Tree): string | null {
  if (typeof tree === "number") return String(tree).replace("-", "−");
  if (typeof tree === "string")
    return tree.length === 1 ? tree : tree === "Pi" ? "π" : null;
  const all = parts(tree).map(plainOf);
  if (all.some((one) => one === null)) return null;
  const [a, b] = all as string[];
  switch (head(tree)) {
    case "Add":
      return all.join(" + ").replaceAll("+ −", "− ");
    case "Negate":
      return /[+−]/.test(a) ? null : `−${a}`;
    case "Power":
      return /^\w$/.test(a) && (b === "2" || b === "3")
        ? `${a}${b === "2" ? "²" : "³"}`
        : null;
    case "Multiply":
      return all.every((one) => /^[\wπ²³]+$/.test(one!)) ? all.join("") : null;
    case "Sin":
    case "Cos":
    case "Tan":
    case "Ln":
      return /^\w$/.test(a)
        ? `${head(tree)!.toLowerCase()} ${a}`
        : `${head(tree)!.toLowerCase()}(${a})`;
    default:
      return null;
  }
}
