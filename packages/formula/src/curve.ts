// Reads the curves of a plot, with what the lines above define filled in: a function of one name,
// an equation in x and y, or a path such as (4 sin 3t, 2 sin 2t).

import { isFormula, limitsOf, type Limit } from "./limits.js";
import { standAlone } from "./line.js";
import type { Scope } from "./scope.js";
import { definitionIn, ReadError, type ReadProblem } from "./read.js";
import { ANGLES } from "./runs.js";
import { fill, head, likeliest, minus, names, parts, type Tree } from "./tree.js";

export type Curve =
  | {
      kind: "curve";
      tree: Tree;
      /** What runs along the axis; null for a constant. */
      by: string | null;
      /** What it says it gives, such as the y of y = 2x: it decides which way the curve runs. */
      of: string | null;
      /** The other names, which get a slider. */
      free: string[];
    }
  /** Wherever this is 0 in the plane of x and y. */
  | { kind: "implicit"; tree: Tree; free: string[] }
  /** Where a point goes while a name runs; it stands still without one. */
  | { kind: "path"; x: Tree; y: Tree; by: string | null; free: string[] }
  /** The part of the plane where all of these hold. */
  | { kind: "region"; limits: Limit[]; free: string[] }
  | { kind: "empty" }
  | { kind: "problem"; problem: ReadProblem };

/** The names of the plane. A value from above never takes their place. */
const PLANE = ["x", "y"];

/** What runs along the axis when the curve doesn't say. */
function alongOf(of: string | null, open: string[]): string | null {
  if (of === "r") {
    const angle = ANGLES.find((name) => open.includes(name));
    if (angle) return angle;
  }
  if (open.length === 0) return null;
  const by = likeliest(open);
  // x = a is an upright line at a.
  return of === "x" && !["y", "t"].includes(by) ? null : by;
}

/** What a path runs with. Two names that are none of these place a point: (a, b). */
const RUNNING = ["t", ...ANGLES, "s", "u"];
const runningIn = (open: string[]): string | null =>
  RUNNING.find((name) => open.includes(name)) ?? (open.length === 1 ? open[0] : null);

export function readCurve(tex: string, scope: Scope): Curve {
  if (!tex.trim()) return { kind: "empty" };
  try {
    return read(tex, scope);
  } catch (error) {
    if (error instanceof ReadError) return { kind: "problem", problem: error.problem };
    throw error;
  }
}

function read(tex: string, scope: Scope): Curve {
  /** With the values from above, but not for what the plot itself runs over. */
  const known = (tree: Tree, keep: (string | null)[]) =>
    fill(
      tree,
      Object.fromEntries(
        Object.entries(scope.values)
          .filter(([name]) => !keep.includes(name))
          .map(([name, { tree: value }]) => [name, value]),
      ),
    );
  /** The names to choose from: those without a value first. */
  const openIn = (tree: Tree) => {
    // Without a name of its own: one that came out of an equation, as t did in T(t) = 40.
    const open = names(tree).filter((name) => !scope.values[name]?.written);
    const unknown = open.filter((name) => !scope.values[name]);
    return unknown.length ? unknown : open;
  };

  const defined = definitionIn(tex);
  const body = standAlone(defined ? defined.body : tex, scope);
  if (head(body) === "Point" && !defined) {
    const by = runningIn(openIn(body));
    const place = known(body, [by]);
    const [x, y] = parts(place);
    return { kind: "path", x, y, by, free: names(place).filter((one) => one !== by) };
  }
  // y = x² + y² says something about y, and doesn't give it.
  const isAbout =
    defined?.takes.length === 0 &&
    PLANE.includes(defined.name) &&
    names(body).includes(defined.name);
  const equation = isAbout ? standAlone(tex, scope) : body;
  if (head(equation) === "Equal" && parts(equation).every(isFormula)) {
    const [left, right] = parts(known(equation, PLANE));
    const tree = minus(left, right);
    const used = names(tree);
    if (used.some((name) => PLANE.includes(name)))
      return {
        kind: "implicit",
        tree,
        free: used.filter((name) => !PLANE.includes(name)),
      };
  }
  if (!defined) {
    const limits = limitsOf(known(body, PLANE));
    if (limits) {
      const used = [...new Set(limits.flatMap(({ tree }) => names(tree)))];
      if (used.some((name) => PLANE.includes(name)))
        return {
          kind: "region",
          limits,
          free: used.filter((name) => !PLANE.includes(name)),
        };
    }
  }
  if (!isFormula(body))
    return { kind: "problem", problem: { why: "unsupported", what: "=" } };
  const of = defined?.name ?? null;
  const by = defined?.takes[0] ?? alongOf(of, openIn(body));
  // A value from above fills in, but not for the name that runs along the axis.
  const tree = known(body, [by]);
  return {
    kind: "curve",
    tree,
    by,
    of,
    free: names(tree).filter((name) => name !== by),
  };
}
