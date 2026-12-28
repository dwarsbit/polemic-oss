// Each curve of a plot as something to draw: a function of what runs along it, a path, or a place
// in the plane where a function is 0.

import { SAMPLES, type Point } from "@scholarkit/plots";
import type { Curve } from "./curve.js";
import { compile, evaluate, rootsBetween, type Values } from "./evaluate.js";
import { extraOf, type PlotBlock, type Slider } from "./model.js";
import {
  hasHead,
  head,
  isBranch,
  isRelation,
  minus,
  names,
  parts,
  piecesOf,
  type Tree,
} from "./tree.js";

export type Drawn = Exclude<Curve, { kind: "empty" | "problem" }>;
type Plain = Extract<Curve, { kind: "curve" }>;
/** Whether there is something to draw. */
export const isDrawn = (curve: Curve | null): curve is Drawn =>
  !!curve && curve.kind !== "empty" && curve.kind !== "problem";
const isPlain = (curve: Curve | null): curve is Plain => curve?.kind === "curve";

/** The names that r counts in when it goes around a point. */
export const ANGLES = ["theta", "phi", "varphi"];

/**
 * Which way a curve runs: up from the axis, as most do, sideways, as x = 2 and x = y² do, or
 * around a point, as r = 1 + cos θ does. `along` is what the plot has along its axis.
 */
function wayOf({ by, of }: Plain, along: string | null): "up" | "sideways" | "around" {
  if (of === "r" && (by === null ? along === null : ANGLES.includes(by)))
    return "around";
  return of !== null && (by === null ? of === (along ?? "x") : of === "x" && by === "y")
    ? "sideways"
    : "up";
}

/** The name along the axis: that of the first curve that runs up from one. */
export const alongOf = (curves: (Curve | null)[]): string | null =>
  curves
    .filter(isPlain)
    .find((curve) => curve.by !== null && wayOf(curve, null) === "up")?.by ?? null;
export const axisOf = (curves: (Curve | null)[]): string => alongOf(curves) ?? "x";

const FIRST: Omit<Slider, "name"> = { from: -5, to: 5, at: 1 };

/** A slider for each name without a value, with what someone set before. */
export function slidersOf(block: PlotBlock, curves: (Curve | null)[]): Slider[] {
  const free = [...new Set(curves.filter(isDrawn).flatMap((curve) => curve.free))];
  return free.map(
    (name) => block.sliders.find((one) => one.name === name) ?? { name, ...FIRST },
  );
}

/** A function of what runs along one of the axes. */
export interface Along {
  way: "up" | "sideways";
  /** The same everywhere. */
  flat: boolean;
  waves: boolean;
  at: (x: number) => number;
  /** Where one of its pieces ends, between two places. */
  breaks: (from: number, to: number) => number[];
}
/** A path that is followed from its start to its end. */
export interface Path {
  way: "path";
  points: Point[];
  /** Goes around a point, so its shape only shows when both axes count equally large. */
  around: boolean;
}
export interface Still {
  way: "still";
  at: Point;
}
/** Wherever a function of the plane is 0. */
export interface Plane {
  way: "plane";
  f: (x: number, y: number) => number;
}
/** The part of the plane where a function is above 0. */
export interface Region {
  way: "region";
  f: (x: number, y: number) => number;
  edges: Array<{ run: Along | Plane; f: Plane["f"]; strict: boolean }>;
}
export type Run = Along | Path | Still | Plane | Region;
export const runsAlong = (run: Run | null): run is Along =>
  run?.way === "up" || run?.way === "sideways";

export function runsOf(block: PlotBlock, curves: (Curve | null)[]): (Run | null)[] {
  const values = Object.fromEntries(
    slidersOf(block, curves).map(({ name, at }) => [name, at]),
  );
  const along = alongOf(curves);
  return curves.map((curve, n): Run | null => {
    if (!isDrawn(curve)) return null;
    if (curve.kind === "implicit") {
      const run = compile(curve.tree);
      return { way: "plane", f: (x, y) => run({ ...values, x, y }) };
    }
    if (curve.kind === "region") {
      const edges = curve.limits.map(
        ({ tree, strict, edge }): Region["edges"][number] => {
          const run = compile(tree);
          const f: Plane["f"] = (x, y) => run({ ...values, x, y });
          if (!edge) return { f, strict, run: { way: "plane", f } };
          const { of, by } = edge;
          return {
            f,
            strict,
            run: alongIn(edge.tree, by, of === "y" ? "up" : "sideways", values),
          };
        },
      );
      return {
        way: "region",
        edges,
        f: (x, y) => {
          let least = Infinity;
          for (const { f } of edges) {
            const value = f(x, y);
            if (Number.isNaN(value)) return NaN;
            if (value < least) least = value;
          }
          return least;
        },
      };
    }
    if (curve.kind === "path") {
      const { by } = curve;
      const [x, y] = [compile(curve.x), compile(curve.y)];
      const at = (t: number): Point => {
        const all = by === null ? values : { ...values, [by]: t };
        return { x: x(all), y: y(all) };
      };
      if (by === null) return { way: "still", at: at(0) };
      const [from, to] = extraOf(block, n).range ?? pathRange(curve);
      const count = 4 * SAMPLES;
      return {
        way: "path",
        around: false,
        points: Array.from({ length: count + 1 }, (_, one) =>
          at(from + ((to - from) * one) / count),
        ),
      };
    }
    const way = wayOf(curve, along);
    if (way !== "around") return alongIn(curve.tree, curve.by, way, values);
    const run = compile(curve.tree);
    const { by } = curve;
    const at = (x: number) => run(by === null ? values : { ...values, [by]: x });
    return { way: "path", around: true, points: circled(at) };
  });
}

/** A function of one name, up from the axis. */
export const alongTree = (tree: Tree, by: string): Along => alongIn(tree, by, "up", {});

function alongIn(
  tree: Tree,
  by: string | null,
  way: Along["way"],
  values: Values,
): Along {
  const run = compile(tree);
  return {
    way,
    flat: by === null,
    waves: way === "up" && by !== null && isWave(tree, by),
    at: (x) => run(by === null ? values : { ...values, [by]: x }),
    breaks: (from, to) => (by === null ? [] : breaksIn(tree, by, values, from, to)),
  };
}

/** Where a path starts and ends when nobody says: once around for a wave. */
export const pathRange = ({
  x,
  y,
  by,
}: Extract<Curve, { kind: "path" }>): [number, number] =>
  by !== null && [x, y].some((one) => isWave(one, by)) ? [0, TURN] : [-10, 10];

/** sin x and the like, which read best against π. */
const isWave = (tree: Tree, by: string): boolean =>
  isBranch(tree) &&
  ((["Sin", "Cos", "Tan", "Cot", "Sec", "Csc"].includes(tree[0]) &&
    names(tree[1]).includes(by) &&
    !hasHead(tree[1], "Power", "Divide")) ||
    parts(tree).some((part) => isWave(part, by)));

/** The places where a function in pieces goes from one to another. */
function breaksIn(
  tree: Tree,
  by: string,
  values: Values,
  from: number,
  to: number,
): number[] {
  const found = new Set<number>();
  const visit = (at: Tree) => {
    if (isRelation(at)) {
      const [a, b] = parts(at);
      // x < 1 changes at 1, exactly.
      const other = a === by ? b : b === by ? a : null;
      const places =
        other !== null && !names(other).includes(by)
          ? [evaluate(other, values)]
          : names(at).includes(by)
            ? rootsOf(minus(a, b))
            : [];
      for (const place of places) if (place > from && place < to) found.add(place);
      return;
    }
    if (head(at) === "Which")
      for (const { where, is } of piecesOf(at)) {
        if (where !== null) visit(where);
        visit(is);
      }
    else for (const part of parts(at)) visit(part);
  };
  const rootsOf = (difference: Tree) => {
    const run = compile(difference);
    return rootsBetween((x) => run({ ...values, [by]: x }), from, to, 400);
  };
  if (hasHead(tree, "Which")) visit(tree);
  return [...found].sort((a, b) => a - b);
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
