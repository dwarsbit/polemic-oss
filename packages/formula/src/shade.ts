// The shade between a curve and the axis, or another curve: where it lies, and how large it is.

import { short, type Point } from "@scholarkit/plots";
import type { Curve } from "./curve.js";
import { areaUnder, rootsBetween } from "./evaluate.js";
import { extraOf, type PlotBlock, type Shade } from "./model.js";
import { runsOf, type Along, type Run } from "./runs.js";
import type { Range, Sight } from "./sight.js";

/** What a shade goes down to when it isn't a curve. */
const AXIS: Pick<Along, "at" | "breaks"> = { at: () => 0, breaks: () => [] };

/** One stretch of a shade, on one side of what it goes down to. */
interface Part {
  from: number;
  till: number;
  area: number;
}
export interface Shaded {
  color: number;
  shade: Shade;
  top: Along;
  bottom: Pick<Along, "at" | "breaks">;
  parts: Part[];
}

export const canShade = (run: Run | null | undefined): run is Along =>
  run?.way === "up";

/** The shades of a plot. One whose curve doesn't run along the axis any more is left out. */
export function shadesOf(block: PlotBlock, runs: (Run | null)[]): Shaded[] {
  return runs.flatMap((top, color): Shaded[] => {
    const { shade } = extraOf(block, color);
    if (!shade || !canShade(top)) return [];
    const bottom = shade.to === null ? AXIS : runs[shade.to];
    if (bottom !== AXIS && !canShade(bottom as Run | null)) return [];
    const down = bottom as Shaded["bottom"];
    return [{ color, shade, top, bottom: down, parts: partsOf(top, down, shade) }];
  });
}

function partsOf(top: Along, bottom: Shaded["bottom"], { from, till }: Shade): Part[] {
  const high = (x: number) => top.at(x) - bottom.at(x);
  const near = 1e-9 * (till - from);
  const breaks = [...top.breaks(from, till), ...bottom.breaks(from, till)];
  const ends = [from, ...breaks, ...rootsBetween(high, from, till, 600), till]
    .filter((one) => one >= from && one <= till)
    .sort((a, b) => a - b)
    .filter((one, n, all) => n === 0 || one - all[n - 1] > near);
  const found: Part[] = [];
  for (let n = 1; n < ends.length; n++) {
    const [a, b] = [ends[n - 1], ends[n]];
    const area = turnsIn(high, a, b) ? NaN : areaUnder(high, a, b);
    const last = found.at(-1);
    // Touching 0, or a new piece on the same side, starts no new part.
    if (last && Math.sign(last.area) === Math.sign(area)) {
      last.till = b;
      last.area += area;
    } else found.push({ from: a, till: b, area });
  }
  return found;
}

/** Whether it changes sides without going through 0: at a pole, where the area has no end. */
function turnsIn(high: (x: number) => number, from: number, till: number): boolean {
  const signs = new Set<number>();
  for (let n = 1; n < 60; n++) {
    const sign = Math.sign(high(from + ((till - from) * n) / 60));
    if (sign) signs.add(sign);
  }
  return signs.has(1) && signs.has(-1);
}

/** How large a shade is, or null when that has no end, or can't be said. */
export function areaOf({ parts }: Shaded): number | null {
  const area = parts.reduce((sum, one) => sum + Math.abs(one.area), 0);
  return Number.isFinite(area) ? area : null;
}

/** An area as text: 4.5, 2.667, or 666.7. */
export const areaText = (area: number): string => short(area, area / 10);

/** More numbers than this say less than none. */
const MOST_NOTES = 4;

/** What a shade looks like on the part of the plane that is in sight. */
export function drawnShade(
  { top, bottom, shade, parts }: Shaded,
  { x, y }: Sight,
  width: number,
): { rings: Point[][]; notes: Array<{ at: Point; text: string }> } {
  const size = y[1] - y[0];
  const clip = (at: number) => Math.min(y[1] + size, Math.max(y[0] - size, at));
  const [from, till] = inside(shade, x);
  if (!(from < till)) return { rings: [], notes: [] };
  const rings: Point[][] = [];
  const near = 1e-9 * (till - from);
  const step = (x[1] - x[0]) / width;
  const breaks = [...top.breaks(from, till), ...bottom.breaks(from, till)];
  const ends = [from, ...breaks.sort((a, b) => a - b), till];
  for (let n = 1; n < ends.length; n++) {
    const [a, b] = [ends[n - 1] + near, ends[n] - near];
    const count = Math.max(1, Math.ceil((b - a) / step));
    let up: Point[] = [];
    let down: Point[] = [];
    const end = () => {
      if (up.length > 1) rings.push([...up, ...down.reverse(), up[0]]);
      [up, down] = [[], []];
    };
    for (let one = 0; one <= count; one++) {
      const at = a + ((b - a) * one) / count;
      const [high, low] = [top.at(at), bottom.at(at)];
      if (Number.isNaN(high) || Number.isNaN(low)) end();
      else {
        up.push({ x: at, y: clip(high) });
        down.push({ x: at, y: clip(low) });
      }
    }
    end();
  }
  const notes = parts.flatMap(({ area, ...part }) => {
    const [left, right] = inside(part, x);
    if (!(left < right) || !Number.isFinite(area) || area === 0) return [];
    const at = middleOf(top, bottom, [left, right], clip);
    return at.y > y[0] && at.y < y[1] ? [{ at, text: areaText(Math.abs(area)) }] : [];
  });
  return { rings, notes: notes.length > MOST_NOTES ? [] : notes };
}

const inside = (one: { from: number; till: number }, x: Range): Range => [
  Math.max(one.from, x[0]),
  Math.min(one.till, x[1]),
];

/** The place that has as much of the shade on its left as on its right. */
function middleOf(
  top: Along,
  bottom: Shaded["bottom"],
  [from, till]: Range,
  clip: (y: number) => number,
): Point {
  let [all, sum] = [0, 0];
  const steps = Array.from({ length: 200 }, (_, n) => {
    const x = from + ((till - from) * (n + 0.5)) / 200;
    const [high, low] = [clip(top.at(x)), clip(bottom.at(x))];
    const tall = Math.abs(high - low) || 0;
    all += tall;
    return { x, y: (high + low) / 2, tall };
  });
  return (
    steps.find(({ tall }) => (sum += tall) >= all / 2 && tall > 0) ?? {
      x: (from + till) / 2,
      y: NaN,
    }
  );
}

/** The shade someone gets at first: what the curve encloses with another one, or with the axis. */
export function firstShade(
  block: PlotBlock,
  curves: (Curve | null)[],
  own: number,
  [from, to]: Range,
): Shade | null {
  const runs = runsOf(block, curves);
  const top = runs[own];
  if (!canShade(top)) return null;
  const others = runs.flatMap((run, n) => (n !== own && canShade(run) ? [n] : []));
  const enclosed = (down: number | null): Shade | null => {
    const bottom = down === null ? AXIS : (runs[down] as Along);
    const met = rootsBetween((x) => top.at(x) - bottom.at(x), from, to)
      .map(neat)
      .sort((a, b) => a - b);
    let best: Shade | null = null;
    const middle = (from + to) / 2;
    const off = (one: Shade) => Math.abs((one.from + one.till) / 2 - middle);
    for (let n = 1; n < met.length; n++) {
      const one = { to: down, from: met[n - 1], till: met[n] };
      const hasEnd = Number.isFinite(areaOf(shadedAs(top, bottom, one)) ?? NaN);
      // Of two as near as each other, the one on the right: sin x from 0 to π.
      if (hasEnd && (!best || off(one) <= off(best) + 1e-9)) best = one;
    }
    return best;
  };
  for (const down of [...others, null]) {
    const found = enclosed(down);
    if (found) return found;
  }
  // Nothing is enclosed: the middle of what is in sight.
  const quarter = (to - from) / 4;
  const [a, b] = [from + quarter, to - quarter].map((one) =>
    Number(one.toPrecision(2)),
  );
  return a < b ? { to: null, from: a, till: b } : { to: null, from, till: to };
}

const shadedAs = (top: Along, bottom: Shaded["bottom"], shade: Shade): Shaded => ({
  color: 0,
  shade,
  top,
  bottom,
  parts: partsOf(top, bottom, shade),
});

/** 2 rather than 1.9999999999998. */
function neat(value: number): number {
  const round = Number(value.toFixed(8));
  return Math.abs(round - value) < 1e-9 && String(round).length < 8 ? round : value;
}
