// Inequalities about the plane, such as y < x + 2, as sides of edges.

import {
  hasHead,
  head,
  isRelation,
  minus,
  names,
  parts,
  worthOf,
  type Tree,
} from "./tree.js";

/** One inequality of a region. */
export interface Limit {
  /** Above 0 on the side that counts. */
  tree: Tree;
  /** Its edge doesn't count, as in y < x. */
  strict: boolean;
  /** The edge as a function, when it is written as one: y < 2x says more than y − 2x < 0. */
  edge: { of: "x" | "y"; tree: Tree; by: string | null } | null;
}

/** Something that has a height: no equation, list or point. */
export const isFormula = (tree: Tree): boolean =>
  !isRelation(tree) &&
  !hasHead(worthOf(tree), "List", "And", "Or", "Prime", "Matrix", "Point");

/** The inequalities that hold together, or null when it says something else. */
export function limitsOf(tree: Tree): Limit[] | null {
  if (head(tree) === "And" || head(tree) === "List") {
    const all = parts(tree).map(limitsOf);
    return all.every((one) => one !== null) ? all.flat() : null;
  }
  const kind = head(tree);
  if (!isRelation(tree) || kind === "Equal" || kind === "NotEqual") return null;
  const [left, right] = parts(tree);
  if (!isFormula(left) || !isFormula(right)) return null;
  const isMore = kind === "Greater" || kind === "GreaterEqual";
  const edgeFor = (of: Tree, is: Tree): Limit["edge"] => {
    if (of !== "x" && of !== "y") return null;
    const used = names(is);
    const by = of === "x" ? "y" : "x";
    return used.includes(of)
      ? null
      : { of, tree: is, by: used.includes(by) ? by : null };
  };
  return [
    {
      tree: isMore ? minus(left, right) : minus(right, left),
      strict: kind === "Less" || kind === "Greater",
      edge: edgeFor(left, right) ?? edgeFor(right, left),
    },
  ];
}
