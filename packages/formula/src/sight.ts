// Which part of the plane shows what the curves of a plot do, when nobody says.

import { around, levelLines, roundUp, type Point } from "@scholarkit/plots";
import type { PlotBlock } from "./model.js";
import { runsAlong, type Along, type Plane, type Run } from "./runs.js";

export type Range = [from: number, to: number];
export interface Sight {
  x: Range;
  y: Range;
  /** One along x is as long as one along y. */
  equal: boolean;
}

/** `shape` is how much wider than high the plot is. */
export function sightOf(
  block: PlotBlock,
  runs: (Run | null)[],
  marks: number[],
  shape: number,
  /** Where something starts or ends along x that has to be in sight. */
  ends: number[] = [],
  /** What was measured. */
  points: Point[] = [],
): Sight {
  const all = runs
    .filter((run) => run !== null)
    .flatMap((run) =>
      run.way === "region" ? run.edges.map((edge) => edge.run) : [run],
    );
  const along = all.filter(runsAlong);
  const stills = all.flatMap((run) => (run.way === "still" ? [run.at] : []));
  const boxes = all.flatMap((run): Box[] =>
    run.way === "plane"
      ? [boxOf(run, shape)]
      : run.way === "path"
        ? [boxAround(run.points, run.around)]
        : [],
  );
  const own = () => {
    const at = [...marks, ...ends, ...stills.map(({ x }) => x)];
    const x = points.length
      ? (block.x.range ??
        snug([...at, ...points.map((one) => one.x)].map((one) => [one, one])))
      : rangeX(block, along, block.x.range ? [] : at);
    const inside = marks.filter((one) => one >= x[0] && one <= x[1]);
    const heights = [
      ...stills.map(({ y }) => y),
      ...points.filter((one) => one.x >= x[0] && one.x <= x[1]).map(({ y }) => y),
    ];
    return { x, y: rangeY(block, along, x, inside, heights) };
  };
  if (boxes.length === 0) return { ...own(), equal: false };
  const equal = boxes.some((box) => box.equal);
  // A curve beside a circle is seen where the circle is, unless it has places of its own to show.
  const others =
    along.length + points.length && marks.length + ends.length + points.length
      ? [own()]
      : [];
  const around = [...boxes, ...others, ...stills.map(({ x, y }) => boxAt(x, y))];
  if (equal)
    return {
      ...equalSight(block, around, shape),
      equal: !(block.x.range && block.y.range),
    };
  const x = block.x.range ?? snug(around.map((box) => box.x));
  return { x, y: block.y.range ?? snug(around.map((box) => box.y)), equal: false };
}

interface Box {
  x: Range;
  y: Range;
  equal?: boolean;
}
const boxAt = (x: number, y: number): Box => ({ x: [x, x], y: [y, y] });

/** From the lowest to the highest, with some room, and from 0 when that is near. */
function snug(all: Range[]): Range {
  const [low, high] = nearZero(all);
  const room = 0.05 * (high - low || 1);
  return [low === 0 ? 0 : low - room, high === 0 ? 0 : high + room];
}

/** The outermost ends, and 0 unless it is far from all of them. */
function nearZero(all: Range[]): Range {
  const ends = all.flat().filter(Number.isFinite);
  if (ends.length === 0) return [-10, 10];
  const [low, high] = [Math.min(...ends), Math.max(...ends)];
  const size = high - low || Math.abs(high) || 1;
  if (low > 0 && low < size * 1.5) return [0, high];
  if (high < 0 && -high < size * 1.5) return [low, 0];
  return [low, high];
}

/** Where a path goes. A line much longer than it is wide would be flat with equal axes. */
function boxAround(points: Point[], isAround: boolean): Box {
  const reach = (way: "x" | "y"): Range => {
    const [low = 0, high = 0] = spreadOf(points.map((one) => one[way]));
    return isAround ? [Math.min(0, low), Math.max(0, high)] : [low, high];
  };
  const [x, y] = [reach("x"), reach("y")];
  const [wide, high] = [x[1] - x[0], y[1] - y[0]];
  return { x, y, equal: isAround || (wide < 5 * high && high < 5 * wide) };
}

/** How far from 0 a curve in the plane is looked for: first where most are. */
const HALVES = [12, 1.2, 120, 0.12, 1200, 12_000];
const CELLS = 64;

/** What to show of a curve in the plane: all of it when it is closed, or else what lies near 0. */
function boxOf({ f }: Plane, shape: number): Box {
  const seen = (half: number) => {
    const points = levelLines(f, [-half, half], [-half, half], CELLS, CELLS).flat();
    if (points.length === 0) return null;
    const reach = (way: "x" | "y"): Range => [
      Math.min(...points.map((one) => one[way])),
      Math.max(...points.map((one) => one[way])),
    ];
    const [x, y] = [reach("x"), reach("y")];
    const far = Math.max(...[...x, ...y].map(Math.abs));
    return { x, y, far, points, closed: far < 0.97 * half };
  };
  for (const half of HALVES) {
    let found = seen(half);
    if (!found) continue;
    // Seen from closer by, or from further away, when it is small, or goes on.
    if (!found.closed) {
      const wider = seen(10 * half);
      if (wider?.closed) found = wider;
    } else if (found.far < half / 6) found = seen(2 * found.far) ?? found;
    if (found.closed) return { x: found.x, y: found.y, equal: true };
    const nearest = found.points.reduce((a, b) =>
      offOf(b, shape) < offOf(a, shape) ? b : a,
    );
    const reach = Math.max((10 * half) / 12, 1.5 * offOf(nearest, shape));
    return { x: [-reach, reach], y: [0, 0], equal: true };
  }
  return { x: [-10, 10], y: [0, 0], equal: true };
}

/** How wide a picture around 0 has to be on either side to hold a place. */
const offOf = ({ x, y }: Point, shape: number): number =>
  Math.max(Math.abs(x), Math.abs(y) * shape);

/** Both axes count equally large, or a circle would look flat. */
function equalSight(
  block: PlotBlock,
  boxes: Box[],
  shape: number,
): { x: Range; y: Range } {
  const { range: x } = block.x;
  const { range: y } = block.y;
  if (x && y) return { x, y };
  const roomy = (all: Range[]): Range => {
    const [low, high] = nearZero(all);
    const room = 0.06 * (high - low || 1);
    return [low - room, high + room];
  };
  const [ownX, ownY] = [
    x ?? roomy(boxes.map((box) => box.x)),
    y ?? roomy(boxes.map((box) => box.y)),
  ];
  const [wide, high] = [ownX[1] - ownX[0], ownY[1] - ownY[0]];
  const size = x ? wide / shape : y ? high : Math.max(high, wide / shape);
  const middle = ([from, to]: Range, half: number): Range => [
    (from + to) / 2 - half,
    (from + to) / 2 + half,
  ];
  return { x: x ?? middle(ownX, (size * shape) / 2), y: y ?? middle(ownY, size / 2) };
}

function rangeX(block: PlotBlock, own: Along[], marks: number[]): Range {
  if (block.x.range) return block.x.range;
  const [from, to] = rangeUp(own, marks);
  // An upright line belongs in sight too.
  const beyond = own
    .flatMap((one) => (one.way === "sideways" && one.flat ? [one.at(0)] : []))
    .filter((x) => Number.isFinite(x) && (x <= from || x >= to));
  return beyond.length
    ? around(1.1 * Math.min(from, ...beyond), 1.1 * Math.max(to, ...beyond), 8)
    : [from, to];
}

function rangeUp(own: Along[], marks: number[]): Range {
  const waves = own.some((one) => one.waves);
  if (marks.length === 0) {
    if (waves) return [-2 * Math.PI, 2 * Math.PI];
    // Where the pieces of a function end is what there is to see of it.
    const ends = own.flatMap((one) => (one.way === "up" ? one.breaks(-1e3, 1e3) : []));
    if (ends.length === 0) return [-10, 10];
    const far = 4 * Math.max(...ends.map(Math.abs)) || 5;
    return around(-far, far, 8);
  }
  const [low, high] = [Math.min(0, ...marks), Math.max(0, ...marks)];
  if (waves && high - low <= 4 * Math.PI) {
    const turns = Math.max(1, Math.ceil(Math.max(-low, high) / (2 * Math.PI)));
    return [-2 * Math.PI * turns, 2 * Math.PI * turns];
  }
  const size = high - low || 5;
  // All solutions on one side of 0, for something such as time: 0 is the start.
  if (low === 0 && own.some((one) => !Number.isFinite(one.at(-size))))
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

/** The heights that show what the curves do: a pole doesn't push everything else flat. */
function rangeY(
  block: PlotBlock,
  own: Along[],
  [from, to]: Range,
  marks: number[],
  others: number[] = [],
): Range {
  if (block.y.range) return block.y.range;
  const seen: number[] = [...others];
  const met = marks
    .flatMap((x) => own.map((one) => (one.way === "up" ? one.at(x) : NaN)))
    .filter(Number.isFinite);
  for (const one of own) {
    if (one.way !== "up") continue;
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
