// Reads the curves of a plot: functions of one name, with what the lines above define filled in.

import { likeliest, standAlone } from "./line";
import type { Scope } from "./scope";
import { definitionIn, ReadError, type ReadProblem } from "./read";
import { ANGLES } from "./plot";
import { fill, hasHead, isRelation, names, type Tree } from "./tree";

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
  | { kind: "empty" }
  | { kind: "problem"; problem: ReadProblem };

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

export function readCurve(tex: string, scope: Scope): Curve {
  if (!tex.trim()) return { kind: "empty" };
  try {
    const defined = definitionIn(tex);
    // y = 2x and f(x) = 2x are both about 2x.
    const body = standAlone(defined ? defined.body : tex, scope);
    if (isRelation(body) || hasHead(body, "List", "And", "Or", "Prime", "Matrix"))
      return { kind: "problem", problem: { why: "unsupported", what: "=" } };
    const values = Object.entries(scope.values);
    const own = defined?.takes[0];
    // A value from above fills in, but not for the name that runs along the axis.
    const known = (tree: Tree, keep: string | null) =>
      fill(
        tree,
        Object.fromEntries(
          values
            .filter(([name]) => name !== keep)
            .map(([name, { tree: value }]) => [name, value]),
        ),
      );
    // Without a name of its own: one that came out of an equation, as t did in T(t) = 40.
    const open = names(body).filter((name) => !scope.values[name]?.written);
    const unknown = open.filter((name) => !scope.values[name]);
    const left = unknown.length ? unknown : open;
    const of = defined?.name ?? null;
    const by = own ?? alongOf(of, left);
    const tree = known(body, by);
    return {
      kind: "curve",
      tree,
      by,
      of,
      free: names(tree).filter((name) => name !== by),
    };
  } catch (error) {
    if (error instanceof ReadError) return { kind: "problem", problem: error.problem };
    throw error;
  }
}
