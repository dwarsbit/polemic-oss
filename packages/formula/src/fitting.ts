// Fits a curve to the measured points of a plot. In the worker: it reads the formula too.

import {
  exponential,
  fitExponential,
  fitModel,
  fitPolynomial,
  fitPower,
  missOf,
  polynomial,
  powerLaw,
  type Fit,
  type Model,
  type Point,
} from "@scholarkit/plots";
import { readCurve } from "./curve.js";
import { compile } from "./evaluate.js";
import type { Table } from "./model.js";
import type { ReadProblem } from "./read.js";
import type { Scope } from "./scope.js";
import { pointsOf } from "./table.js";
import { fill, head, isBranch, parts, type Tree } from "./tree.js";
import { writeName, writeTex } from "./write.js";

/** What came out of a fit. */
export type Fitted =
  | {
      kind: "fit";
      /** The function with its numbers, as exact as they are known. */
      tree: Tree;
      /** What runs along the axis. */
      by: string;
      /** The whole of it for a sheet, with as many digits as make a difference: T(t) = … */
      tex: string;
      /** Null when all points are equally high. */
      r2: number | null;
      /** The numbers that were open in someone's own formula. */
      open: Array<{ name: string; value: number }>;
    }
  | { kind: "problem"; problem: ReadProblem }
  /** It takes at least this many different places. */
  | { kind: "few"; wants: number }
  /** Nothing comes near, or a value doesn't exist at one of the points. */
  | { kind: "none"; open: string[] };

export function fitTable(table: Table, scope: Scope): Fitted | null {
  const { fit } = table;
  if (!fit) return null;
  const points = pointsOf(table);
  const places = new Set(points.map(({ x }) => x)).size;
  const { x } = table;
  /** A fit with its numbers, and how to write one. */
  const done = (
    found: Fit | null,
    model: Model,
    write: (values: number[]) => Tree,
    open: string[] = [],
  ): Fitted => {
    if (!found) return { kind: "none", open };
    const said = write(rounded(found.values, model, points));
    return {
      kind: "fit",
      tree: write(found.values),
      by: x,
      tex: `${writeName(table.y)}(${writeName(x)})=${writeTex(said)}`,
      r2: found.r2,
      open: open.map((name, n) => ({ name, value: found.values[n] })),
    };
  };

  switch (fit.kind) {
    case "line":
    case "parabola": {
      const degree = fit.kind === "line" ? 1 : 2;
      if (places <= degree) return { kind: "few", wants: degree + 1 };
      return done(fitPolynomial(points, degree), polynomial, (values) =>
        tidy([
          "Add",
          ...values
            .map((value, n): Tree => ["Multiply", value, ["Power", x, n]])
            .toReversed(),
        ]),
      );
    }
    case "exponential":
      if (places < 2) return { kind: "few", wants: 2 };
      return done(fitExponential(points), exponential, ([a, b]) =>
        tidy(["Multiply", a, ["Power", "ExponentialE", ["Multiply", b, x]]]),
      );
    case "power":
      if (places < 2) return { kind: "few", wants: 2 };
      return done(fitPower(points), powerLaw, ([a, b]) =>
        tidy(["Multiply", a, ["Power", x, b]]),
      );
    case "own": {
      const { tex, start } = fit;
      if (!tex.trim()) return null;
      // As a function of what the points have along the axis, unless it says so itself.
      const curve = readCurve(
        tex.includes("=") ? tex : `${writeName(table.y)}(${writeName(x)})=${tex}`,
        scope,
      );
      if (curve.kind !== "curve")
        return {
          kind: "problem",
          problem:
            curve.kind === "problem" ? curve.problem : { why: "unsupported", what: "" },
        };
      const { tree, free } = curve;
      const by = curve.by ?? x;
      if (places < free.length) return { kind: "few", wants: free.length };
      const run = compile(tree);
      const model: Model = (at, values) => {
        const all: Record<string, number> = { [by]: at };
        free.forEach((name, n) => (all[name] = values[n]));
        return run(all);
      };
      const found = fitModel(
        model,
        points,
        free.length,
        free.map((name) => (Object.hasOwn(start, name) ? start[name] : undefined)),
      );
      return done(
        found,
        model,
        (values) =>
          tidy(
            fill(tree, {
              ...Object.fromEntries(free.map((name, n) => [name, values[n]])),
              ...(by === x ? {} : { [by]: x }),
            }),
          ),
        free,
      );
    }
  }
}

/** With as few digits as leave the curve where it is. */
function rounded(values: number[], model: Model, points: Point[]): number[] {
  const heights = points.map(({ y }) => y);
  const spread =
    Math.max(...heights) - Math.min(...heights) || Math.max(...heights.map(Math.abs));
  const drawn = points.map(({ x }) => ({ x, y: model(x, values) }));
  /** 0 for a number that is only there because computers round. */
  const cleared = (all: number[]) =>
    all.map((value, n) =>
      missOf(model, drawn, all.with(n, 0)) - missOf(model, drawn, all) <=
      points.length * (1e-8 * spread) ** 2
        ? 0
        : value,
    );
  const least = missOf(model, points, values) / points.length;
  for (let digits = 3; digits < 12; digits++) {
    const short = values.map((value) => Number(value.toPrecision(digits)));
    const moved = missOf(model, drawn, short) / points.length;
    if (moved <= Math.max(1e-2 * least, (1e-4 * spread) ** 2)) return cleared(short);
  }
  return values;
}

/** Numbers put together where they were filled in: 0.2t rather than −(−0.2t). */
function tidy(tree: Tree): Tree {
  if (!isBranch(tree)) return tree;
  const own = [tree[0], ...parts(tree).map(tidy)] as Tree;
  const all = parts(own);
  const isNumber = (one: Tree): one is number => typeof one === "number";
  const neat = (value: number) => Number(value.toPrecision(14));
  switch (head(own)) {
    case "Negate":
      if (isNumber(all[0])) return -all[0];
      if (head(all[0]) === "Multiply" && isNumber(parts(all[0])[0])) {
        const [first, ...rest] = parts(all[0]);
        return tidy(["Multiply", -(first as number), ...rest]);
      }
      return own;
    case "Multiply": {
      const flat = all.flatMap((one) =>
        head(one) === "Multiply" ? parts(one) : [one],
      );
      const number = neat(flat.filter(isNumber).reduce((a, b) => a * b, 1));
      const rest = flat.filter((one) => !isNumber(one));
      if (rest.length === 0 || number === 0) return number;
      if (number !== 1) rest.unshift(number);
      return rest.length === 1 ? rest[0] : ["Multiply", ...rest];
    }
    case "Add": {
      const flat = all.flatMap((one) => (head(one) === "Add" ? parts(one) : [one]));
      const number = neat(flat.filter(isNumber).reduce((a, b) => a + b, 0));
      const rest = flat.filter((one) => !isNumber(one));
      if (rest.length === 0) return number;
      if (number !== 0) rest.push(number);
      return rest.length === 1 ? rest[0] : ["Add", ...rest];
    }
    case "Power":
      return all[1] === 0 ? 1 : all[1] === 1 ? all[0] : own;
    default:
      return own;
  }
}
