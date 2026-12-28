// Between our trees and Compute Engine.

import type { Expression } from "@cortex-js/compute-engine";
import { engine, settle } from "./read.js";
import { head, isBranch, names, parts, type Tree } from "./tree.js";

/** Our tree as Compute Engine takes it. Decimals go in as fractions, so its answers stay exact. */
export function toEngine(tree: Tree): unknown {
  if (typeof tree === "number")
    return Number.isInteger(tree) ? tree : (asFraction(tree) ?? tree);
  if (!isBranch(tree)) return tree;
  const all = parts(tree);
  switch (tree[0]) {
    case "Limit": {
      const [body, name, at, side] = all;
      const limit = ["Limit", ["Function", toEngine(body), name], toEngine(at)];
      return side ? [...limit, side] : limit;
    }
    case "Log":
      return ["Log", ...all.map(toEngine)];
    default:
      return [tree[0], ...all.map(toEngine)];
  }
}

export function asFraction(value: number): ["Rational", number, number] | null {
  const digits = /^-?\d+\.(\d{1,12})$/.exec(String(value))?.[1].length;
  if (!digits) return null;
  const below = 10 ** digits;
  const above = Math.round(value * below);
  const shared = divisor(Math.abs(above), below);
  return ["Rational", above / shared, below / shared];
}

export const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);

export const box = (tree: Tree): Expression =>
  engine().box(toEngine(tree) as Parameters<ReturnType<typeof engine>["box"]>[0]);

/** What Compute Engine answers as our tree, or null when it holds something we don't know. */
export function fromEngine(answer: Expression | null | undefined): Tree | null {
  if (!answer) return null;
  try {
    return neat(settle(answer.json));
  } catch {
    return null;
  }
}

/** Runs something in Compute Engine that may fail or take too long: then there's no answer. */
export function attempt<T>(run: () => T): T | null {
  try {
    return run() ?? null;
  } catch {
    return null;
  }
}

/** Never below 0 as anyone can see: e^x, and x² + 1. */
function isAbove(tree: Tree): boolean {
  if (typeof tree === "number") return tree >= 0;
  const [a, b] = parts(tree);
  if (head(tree) === "Power")
    return a === "ExponentialE" || (typeof b === "number" && b > 0 && b % 2 === 0);
  return head(tree) === "Add" && parts(tree).every(isAbove);
}

/** Rewrites what is right but reads badly: x^{1/2}, −ln(9/14), a fraction in a fraction. */
export function neat(tree: Tree): Tree {
  if (!isBranch(tree)) return tree;
  const all = parts(tree).map(neat);
  const [a, b] = all;
  switch (tree[0]) {
    case "Power": {
      if (b === 1) return a;
      if (head(b) === "Divide" && typeof parts(b)[1] === "number") {
        const [top, below] = parts(b) as [Tree, number];
        if (typeof top === "number" && top > 0)
          return below === 2 && top === 1 ? ["Sqrt", a] : ["Power", a, b];
        if (top === -1 && below === 2) return ["Divide", 1, ["Sqrt", a]];
      }
      return ["Power", a, b];
    }
    case "Abs":
      return isAbove(a) ? a : ["Abs", a];
    case "Negate":
      if (typeof a === "number") return -a;
      if (head(a) === "Negate") return parts(a)[0];
      if (head(a) === "Multiply" || head(a) === "Divide") {
        const [first, ...rest] = parts(a);
        if (typeof first === "number" && first < 0)
          return neat([head(a)!, -first, ...rest]);
        if (head(first) === "Divide" && Number(parts(first)[0]) < 0)
          return neat([
            head(a)!,
            ["Divide", -Number(parts(first)[0]), parts(first)[1]],
            ...rest,
          ]);
      }
      return flipLog(["Multiply", -1, a]) ?? ["Negate", a];
    case "Multiply": {
      const flat = all.flatMap((one) =>
        head(one) === "Multiply" ? parts(one) : [one],
      );
      if (flat.some((one) => one === 0)) return 0;
      const kept = flat.filter((one) => one !== 1);
      if (kept.length === 0) return 1;
      if (kept.length === 1) return kept[0];
      return flipLog(["Multiply", ...kept]) ?? ["Multiply", ...kept];
    }
    case "Divide": {
      if (b === 1) return a;
      if (a === 0) return 0;
      if (head(b) === "Power" && parts(b)[0] === "ExponentialE" && head(a) !== "Add")
        // C/e^{2x} is C e^{−2x}.
        return neat([
          "Multiply",
          a,
          ["Power", "ExponentialE", neat(["Negate", parts(b)[1]])],
        ]);
      if (typeof b === "number" && b < 0) return neat(["Negate", ["Divide", a, -b]]);
      return flipLog(["Divide", a, b]) ?? ["Divide", a, b];
    }
    case "Add": {
      const kept = all
        .flatMap((one) => (head(one) === "Add" ? parts(one) : [one]))
        .filter((one) => one !== 0);
      if (kept.length === 0) return 0;
      return kept.length === 1 ? kept[0] : (overOne(kept) ?? ["Add", ...kept]);
    }
    case "Ln":
      if (a === "ExponentialE") return 1;
      if (a === 1) return 0;
  }
  return [tree[0], ...all];
}

/** Numbers with a line in them go over one: (1 + √5)/2, not 1/2 + √5/2. */
function overOne(terms: Tree[]): Tree | null {
  const split = terms.map((term): [Tree, number] | null => {
    const [negative, size] =
      head(term) === "Negate" ? [true, parts(term)[0]] : [false, term];
    const [above, below] = head(size) === "Divide" ? parts(size) : [size, 1];
    if (typeof below !== "number" || !Number.isInteger(below)) return null;
    return [negative ? neat(["Negate", above]) : above, below];
  });
  if (split.some((one) => one === null || holdsName(one[0]))) return null;
  const all = split as [Tree, number][];
  if (all.filter(([, below]) => below > 1).length < 2) return null;
  const shared = all.reduce((a, [, b]) => (a * b) / divisor(a, b), 1);
  return [
    "Divide",
    [
      "Add",
      ...all.map(([above, below]) => {
        const by = shared / below;
        return by === 1
          ? above
          : typeof above === "number"
            ? above * by
            : neat(["Multiply", by, above]);
      }),
    ],
    shared,
  ];
}

const holdsName = (tree: Tree): boolean => names(tree).length > 0;

/** −ln(9/14) is ln(14/9), and −ln(1/2) is ln 2. */
function flipLog(tree: Tree): Tree | null {
  if (!isBranch(tree)) return null;
  const all = parts(tree);
  const signAt = all.findIndex((one) => typeof one === "number" && one < 0);
  const negative =
    signAt >= 0
      ? signAt
      : all.findIndex(
          (one) =>
            head(one) === "Negate" ||
            (head(one) === "Divide" &&
              typeof parts(one)[0] === "number" &&
              (parts(one)[0] as number) < 0),
        );
  if (negative < 0) return null;
  const logAt = all.findIndex((one, n) => n !== negative && flipped(one) !== null);
  if (logAt < 0) return null;
  const changed = all.map((one, n) => {
    if (n === logAt) return flipped(one) as Tree;
    if (n !== negative) return one;
    if (typeof one === "number") return -one;
    if (head(one) === "Negate") return parts(one)[0];
    return ["Divide", -(parts(one)[0] as number), parts(one)[1]] as Tree;
  });
  return neat([tree[0], ...changed]);
}

/** Minus a formula, by turning the fraction in its logarithm around: ln(9/14)/5 has ln(14/9)/5. */
function flipped(tree: Tree): Tree | null {
  if (head(tree) !== "Multiply" && head(tree) !== "Divide") return below1(tree);
  const all = parts(tree);
  const at = all.findIndex((one) => flipped(one) !== null);
  // Under the line it works the same way.
  return at < 0
    ? null
    : [head(tree)!, ...all.map((one, n) => (n === at ? flipped(one)! : one))];
}

/** ln(b/a) for ln(a/b) with a under b, or null. */
function below1(tree: Tree): Tree | null {
  if (head(tree) !== "Ln") return null;
  const [inside] = parts(tree);
  if (head(inside) !== "Divide") return null;
  const [a, b] = parts(inside);
  if (typeof a !== "number" || typeof b !== "number" || !(a > 0 && a < b)) return null;
  return ["Ln", a === 1 ? b : ["Divide", b, a]];
}

/** How hard a formula is to read, to pick the easiest of several that are equal. */
export function weight(tree: Tree): number {
  if (typeof tree === "number")
    return 1 + (Number.isInteger(tree) ? String(Math.abs(tree)).length * 0.3 : 3);
  if (typeof tree === "string") return 1;
  const own =
    tree[0] === "Negate" || tree[0] === "Add" || tree[0] === "Multiply"
      ? 0.6
      : tree[0] === "Divide"
        ? 0.8
        : 1.2;
  return own + parts(tree).reduce<number>((sum, part) => sum + weight(part), 0);
}

export const easiest = (trees: (Tree | null)[]): Tree | null =>
  trees.reduce<Tree | null>(
    (best, one) =>
      one !== null && (best === null || weight(one) < weight(best) - 1e-9) ? one : best,
    null,
  );
