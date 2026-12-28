// Shows that two sides are equal, one step at a time, or finds values for which they aren't.

import { attempt, box, fromEngine } from "./ce.js";
import { compare, sameValue } from "./check.js";
import { conditionsOf } from "./holds.js";
import {
  anglesIn,
  fractionOf,
  fractionTree,
  multiply,
  polyTree,
  provenEqual,
  quietly,
  reduce,
  same,
  tidied,
  type Angles,
  type Fraction,
} from "./poly.js";
import type { Rule, Step } from "./steps.js";
import type { Answer } from "./task.js";
import { plainly } from "./where.js";
import { hasHead, head, mapTree, names, parts, sameTree, type Tree } from "./tree.js";

type Equal = Extract<Answer, { kind: "equal" }>;

export function showEqual(left: Tree, right: Tree): Equal {
  const answer: Equal = {
    kind: "equal",
    is: null,
    holds: [],
    example: null,
    steps: [],
  };
  const example = differAt(left, right);
  if (example) return { ...answer, is: false, example };
  answer.holds = plainly(conditionsOf(["Equal", left, right]));
  if (provenEqual(left, right) || engineSays(left, right))
    return {
      ...answer,
      is: true,
      steps: quietly(() => stepsBetween(left, right)) ?? [],
    };
  return answer;
}

function engineSays(left: Tree, right: Tree): boolean {
  if (sameTree(left, right)) return true;
  if (sameValue(left, right) !== true) return false;
  const apart: Tree = ["Add", left, ["Negate", right]];
  return fromEngine(attempt(() => box(apart).simplify())) === 0;
}

const SMALL = [1, 2, 3, 0.5, -1, 5];

/** Where the sides differ, with values as small as they come. */
export function whereApart(left: Tree, right: Tree): ReturnType<typeof compare> {
  const over = [...new Set([...names(left), ...names(right)])];
  return compare(
    left,
    right,
    SMALL.map((_, n) =>
      Object.fromEntries(over.map((name, m) => [name, SMALL[(n + m) % SMALL.length]])),
    ),
  );
}

/** Values for which the sides differ. Null when there are none, or they are matrices. */
export function differAt(left: Tree, right: Tree): Equal["example"] {
  const found = whereApart(left, right);
  if (found === null || found === true || found.by === "size" || found.cell)
    return null;
  return { values: found.values, left: found.left, right: found.right };
}

const BASIC: Record<string, (a: Tree) => Tree> = {
  Tan: (a) => ["Divide", ["Sin", a], ["Cos", a]],
  Cot: (a) => ["Divide", ["Cos", a], ["Sin", a]],
  Sec: (a) => ["Divide", 1, ["Cos", a]],
  Csc: (a) => ["Divide", 1, ["Sin", a]],
};

/** The ways from a side to one plain fraction. */
function down(side: Tree, angles: Angles): { steps: Step[]; end: Fraction } | null {
  const steps: Step[] = [{ tree: side, rule: "start", with: [] }];
  const push = (tree: Tree, rule: Rule, more: Tree[] = []) => {
    if (!sameTree(tree, steps[steps.length - 1].tree))
      steps.push({ tree, rule, with: more });
  };
  const basic = new Map<string, Tree>();
  const first = mapTree(side, (at) => {
    const change = BASIC[head(at) ?? ""];
    if (!change) return at;
    const [a] = parts(at);
    basic.set(JSON.stringify(at), ["Equal", at, change(a)]);
    return change(a);
  });
  push(first, "write-in-sin-cos", [...basic.values()]);
  const used = new Map<string, Tree>();
  const second = mapTree(first, (at) => {
    if (head(at) !== "Sin" && head(at) !== "Cos") return at;
    const own = quietly(() => fractionOf(at, angles));
    if (!own) return at;
    const tree = fractionTree(own);
    if (sameTree(tree, at)) return at;
    used.set(JSON.stringify(at), ["Equal", at, tree]);
    return tree;
  });
  push(second, "split-angles", [...used.values()]);
  const end = fractionOf(second, angles);
  if (!end) return null;
  return { steps, end };
}

const isPlain = ({ below }: Fraction): boolean => below.size === 1 && below.has("");

/** From the left side to the right one. */
export function stepsBetween(left: Tree, right: Tree): Step[] {
  const angles = anglesIn(left, right);
  const [a, b] = [down(left, angles), down(right, angles)];
  if (!a || !b || hasHead(["List", left, right], "Ln", "Log")) return ends(left, right);
  const over = (one: Fraction): Step => ({
    tree: fractionTree(isPlain(one) ? one : tidied(one)),
    rule: isPlain(one) ? "expand" : "one-fraction",
    with: [],
  });
  const reduced = (one: Fraction): Step => ({
    tree: fractionTree(tidied({ top: reduce(one.top), below: reduce(one.below) })),
    rule: "pythagoras",
    with: [],
  });
  const middle: Step[] = [];
  let [x, y] = [tidied(a.end), tidied(b.end)];
  middle.push(over(a.end));
  b.steps.push(over(b.end));
  /** sin² + cos² becomes 1 where that makes it shorter. */
  const shorter = (one: Fraction): Fraction | null => {
    const own = tidied({ top: reduce(one.top), below: reduce(one.below) });
    return own.top.size + own.below.size < one.top.size + one.below.size ? own : null;
  };
  const [short, low] = [shorter(x), shorter(y)];
  if (short) {
    x = short;
    middle.push({ tree: fractionTree(x), rule: "pythagoras", with: [] });
  }
  if (low) {
    y = low;
    b.steps.push({ tree: fractionTree(y), rule: "pythagoras", with: [] });
  }
  const fits = (p: Fraction, q: Fraction) =>
    same(p.top, q.top) && same(p.below, q.below);
  if (fits(x, y)) {
    // They have met.
  } else if (isPlain(x) && isPlain(y)) middle.push(reduced(x));
  else if (isPlain(y)) {
    // (x² − 1)/(x − 1) is (x − 1)(x + 1)/(x − 1).
    const [below, rest] = [polyTree(x.below), fractionTree(y)];
    middle.push(
      { tree: ["Divide", ["Multiply", below, rest], below], rule: "factor", with: [] },
      { tree: rest, rule: "cancel", with: [below] },
    );
  } else if (isPlain(x)) {
    const [below, rest] = [polyTree(y.below), fractionTree(x)];
    middle.push(
      {
        tree: ["Divide", ["Multiply", rest, below], below],
        rule: "times-top-and-bottom",
        with: [below],
      },
      { tree: fractionTree(y), rule: "expand", with: [] },
    );
  } else {
    const factor = polyTree(y.top);
    const [top, below] = [polyTree(x.top), polyTree(x.below)];
    const upper: Tree = factor === 1 ? top : ["Multiply", top, factor];
    if (factor !== 1)
      middle.push({
        tree: ["Divide", upper, ["Multiply", below, factor]],
        rule: "times-top-and-bottom",
        with: [factor],
      });
    const wide = multiply(x.below, y.top);
    middle.push({ tree: ["Divide", upper, polyTree(wide)], rule: "expand", with: [] });
    const goal = multiply(x.top, y.below);
    const lower: Tree =
      goal.size === 1 ? polyTree(goal) : ["Multiply", top, polyTree(y.below)];
    middle.push({
      tree: ["Divide", upper, top === 1 ? polyTree(y.below) : lower],
      rule: same(goal, wide) ? "factor" : "pythagoras",
      with: [],
    });
    if (top !== 1)
      middle.push({
        tree: ["Divide", factor, polyTree(y.below)],
        rule: "cancel",
        with: [top],
      });
  }
  // The right side's own steps, from its end back to how it was written.
  const back = b.steps
    .map((step, n) => ({
      tree: step.tree,
      rule: b.steps[n + 1]?.rule ?? "expand",
      with: b.steps[n + 1]?.with ?? [],
    }))
    .reverse();
  const all = [...a.steps, ...middle, ...back];
  const kept: Step[] = [];
  for (const step of all) {
    const before = kept[kept.length - 1];
    if (before && looksSame(before.tree, step.tree)) continue;
    // Every line is looked at once more by numbers.
    if (sameValue(step.tree, left) === false) return ends(left, right);
    kept.push(step);
  }
  return kept;
}

const ends = (left: Tree, right: Tree): Step[] => [
  { tree: left, rule: "start", with: [] },
  {
    tree: right,
    rule: hasHead(["List", left, right], "Ln", "Log") ? "log-rules" : "simplify",
    with: [],
  },
];

/** The same but for the order of terms and factors. */
export function looksSame(a: Tree, b: Tree): boolean {
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
}

const sorted = (tree: Tree): Tree =>
  mapTree(tree, (at) =>
    head(at) === "Add" || head(at) === "Multiply"
      ? [
          head(at)!,
          ...parts(at)
            .map((one) => JSON.stringify(one))
            .sort()
            .map((one) => JSON.parse(one) as Tree),
        ]
      : at,
  );
