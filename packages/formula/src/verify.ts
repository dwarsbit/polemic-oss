// Check my steps: whether each line of someone's work follows from the line before it.

import { cellsAt, close, fits, holds, lostDigits } from "./check.js";
import { compile, evaluate, rootsBetween, type Values } from "./evaluate.js";
import { whereApart } from "./equal.js";
import { isKept } from "./exact.js";
import { measure, near, over, same } from "./near.js";
import { standAlone } from "./line.js";
import type { Scope } from "./scope.js";
import { ReadError, type ReadProblem } from "./read.js";
import { solveEquation, solveInequality, solveSystem } from "./solve.js";
import { openName, slopesOf, worked } from "./work.js";
import {
  fill,
  hasHead,
  head,
  isMatrix,
  isRelation,
  likeliest,
  minus,
  names,
  parts,
  rowsOf,
  sameTree,
  type Tree,
} from "./tree.js";

/** What probably went wrong, for a hint. */
export type Slip =
  /** (x − 3)² = 4 gives x − 3 = −2 too. */
  | "other-root"
  /** Both sides were divided by something that can be 0. */
  | "divided"
  /** Squaring both sides lets in values that don't fit. */
  | "squared"
  /** A term changed sides but kept its sign. */
  | "sign"
  /** Dividing by a number below 0 turns < into >. */
  | "turn"
  | null;

export type Verdict =
  | { is: "empty" }
  | { is: "problem"; problem: ReadProblem }
  | { is: "given"; tree: Tree }
  | { is: "right"; tree: Tree; rounded: boolean }
  /** A value that fits the line before but not this one, or the other way round. */
  | {
      is: "loses" | "adds";
      tree: Tree;
      name: string;
      value: Tree;
      slip: Slip;
      /** The other way round goes wrong too: it has other answers, not fewer. */
      both?: true;
    }
  | {
      is: "differs";
      tree: Tree;
      values: Values;
      before: number;
      after: number;
      /** What the numbers are of, when it isn't the line itself: a cell of a matrix, from 1. */
      of: { row: number; column: number } | "slope" | null;
      slip: Slip;
    }
  /** Matrices with other numbers of rows and columns. */
  | { is: "resized"; tree: Tree; before: [number, number]; after: [number, number] }
  /** It can't be compared with the line before. */
  | { is: "unknown"; tree: Tree };

export function checkLines(lines: string[], scope: Scope): Verdict[] {
  let before: Tree | null = null;
  return lines.map((tex) => {
    if (!tex.trim()) return { is: "empty" };
    let tree: Tree;
    try {
      // “= 2x + 3” goes on from the line above.
      tree = standAlone(tex.replace(/^\s*(?:&\s*)?=/, ""), scope);
    } catch (error) {
      if (error instanceof ReadError) return { is: "problem", problem: error.problem };
      throw error;
    }
    const last = before;
    before = tree;
    return last === null ? { is: "given", tree } : follows(last, tree);
  });
}

const isStatement = (tree: Tree): boolean =>
  isRelation(tree) || ["And", "Or", "List"].includes(head(tree) ?? "");

export interface About {
  /** The letter that the lines are about; left out, the likeliest one. */
  name?: string;
  /** Lengths, times and the like: that letter is never below 0. */
  positive?: boolean;
}

/** `deep` when it only tries whether another line would have been right. */
export function follows(
  before: Tree,
  after: Tree,
  deep = false,
  about: About = {},
): Verdict {
  if (sameTree(before, after) && !lostDigits(after))
    return { is: "right", tree: after, rounded: false };
  const [a, b] = [isStatement(before), isStatement(after)];
  if (!a && !b) return compareValues(before, after);
  // ∫ … = x²/2 + C on one line, and so on.
  if (!a || !b) return { is: "unknown", tree: after };
  return compareStatements(before, after, deep, about);
}

function compareValues(before: Tree, after: Tree): Verdict {
  const right: Verdict = { is: "right", tree: after, rounded: false };
  const unknown: Verdict = { is: "unknown", tree: after };
  const open = openName(before) ?? openName(after);
  // Two integrals are compared by their slopes, so a + C that comes along is any number.
  const pair = open
    ? slopesOf(before, after, open)
    : [before, sameConstant(before, after)];
  const found = pair && whereApart(pair[0], pair[1]);
  if (!found) return unknown;
  if (found === true) return right;
  if (found.by === "size")
    return { is: "resized", tree: after, before: found.left, after: found.right };
  if (!open && isRoundedTo(before, after)) return { ...right, rounded: true };
  return {
    is: "differs",
    tree: after,
    values: found.values,
    before: found.left,
    after: found.right,
    of: open ? "slope" : found.cell,
    slip: null,
  };
}

/** The c of + c is the C of + C, unless the line before has a c of its own. */
function sameConstant(before: Tree, after: Tree): Tree {
  if (isRelation(before) || isRelation(after)) {
    const sides = parts(before);
    return head(before) === head(after)
      ? ([
          head(after)!,
          ...parts(after).map((side, n) => sameConstant(sides[n] ?? 0, side)),
        ] as Tree)
      : after;
  }
  for (const [one, other] of [
    ["C", "c"],
    ["c", "C"],
  ])
    if (isAddedOnce(before, one, other) && isAddedOnce(after, other, one))
      return fill(after, { [other]: one });
  return after;
}

/** Whether a name is only there as a term of its own, and another isn't there at all. */
function isAddedOnce(tree: Tree, name: string, without: string): boolean {
  if (head(tree) !== "Add" || names(tree).includes(without)) return false;
  const [own, rest] = [
    parts(tree).filter((term) => term === name),
    parts(tree).filter((term) => term !== name),
  ];
  return own.length === 1 && !rest.some((term) => names(term).includes(name));
}

/** Whether a line is the one before, worked out and rounded. */
function isRoundedTo(before: Tree, after: Tree): boolean {
  if (names(before).length > 0) return false;
  if (typeof after === "number") return isRounded(evaluate(before), after);
  const cells = isMatrix(after) && cellsAt(before);
  return (
    !!cells &&
    rowsOf(after).every((row, r) =>
      row.every(
        (one, c) =>
          same(near(evaluate(one)), cells[r][c]) === true ||
          (typeof one === "number" && isRounded(cells[r][c].value, one)),
      ),
    )
  );
}

/** 1.17 for 1.1673…: right at the digits that were written. */
function isRounded(exact: number, written: number): boolean {
  const digits = /\.(\d+)$/.exec(String(written))?.[1].length ?? 0;
  if (digits === 0 && Math.abs(exact) < 10) return false;
  return Math.abs(exact - written) <= 0.5000001 * 10 ** -digits;
}

/** Values for the other letters, so that one unknown is left. */
const OTHERS = [1.3, 2.1, 0.7, 3.4, 1.9];

function compareStatements(
  earlier: Tree,
  written: Tree,
  deep: boolean,
  about: About,
): Verdict {
  // The derivative in f'(x) = 0 is taken first, or there is nothing to solve.
  const before = asChoice(worked(earlier));
  const after = asChoice(worked(sameConstant(earlier, written)));
  if ([before, after].some(isSystem)) return compareSystems(before, after);
  const right: Verdict = { is: "right", tree: after, rounded: false };
  const all = [...new Set([...names(before), ...names(after)])];
  if (all.length === 0) {
    const [a, b] = [holds(before, {}), holds(after, {})];
    return a !== null && a === b ? right : { is: "unknown", tree: after };
  }
  // x = 2 or x = 3 is about x, whatever the letters.
  const name =
    about.name ??
    [before, after].map(isolated).find((one) => one !== null) ??
    likeliest(all);
  if (!names(before).includes(name) || !names(after).includes(name))
    return { is: "unknown", tree: after };
  const [one, two] = [repeated(before, name, after), repeated(after, name, before)];
  const others = [...new Set([one, two].flatMap((line) => names(line.is)))].filter(
    (other) => other !== name,
  );

  let seen = 0;
  for (let round = 0; round < (others.length ? 3 : 1); round++) {
    const values = Object.fromEntries(
      others.map((one, n) => [one, OTHERS[(round + n) % OTHERS.length]]),
    );
    const [a, b] = [one, two].map((line) => fill(line.is, values));
    const [p, q] = [one, two].map((line) =>
      pointsOf(fill(line.near, values), name)?.filter(
        ({ at }) => !about.positive || !(evaluate(at) < 0),
      ),
    );
    if (!p || !q) continue;
    // Every place that either line is about says something about the other one too.
    const places = [...p, ...q].map((point) => ({
      point,
      in: [holdsAt(a, name, point), holdsAt(b, name, point)],
    }));
    const lost = places.find((one) => one.in[0] === true && one.in[1] === false);
    const extra = places.find((one) => one.in[1] === true && one.in[0] === false);
    if (
      lost &&
      extra &&
      roundedTo(
        after,
        name,
        p.map(({ at }) => at),
      )
    )
      return { ...right, rounded: true };
    const wrong = lost ?? extra;
    if (wrong)
      return {
        is: lost ? "loses" : "adds",
        tree: after,
        name,
        value: wrong.point.at,
        slip: slipOf(
          before,
          after,
          name,
          // The value itself only says something when no letters were filled in.
          others.length > 0 ? null : wrong.point.at,
          !!lost,
          deep,
          about,
        ),
        ...(lost && extra ? { both: true } : {}),
      };
    if (places.some((one) => one.in.includes(null))) continue;
    // Neither has a solution to compare: then they have to be multiples of each other.
    if (places.some((one) => one.in[0]) || multiples(a, b, name)) seen++;
  }
  return seen > 0 ? right : { is: "unknown", tree: after };
}

/** How many times to both sides a repeating solution is looked at. */
const TURNS = 12;

/** x = kπ on its own line is about every whole k. `near` holds the first few of them. */
function repeated(tree: Tree, name: string, other: Tree): { is: Tree; near: Tree } {
  const whole = names(tree).find(
    (one) => /^[kmn]$/.test(one) && one !== name && !names(other).includes(one),
  );
  const all = head(tree) === "Or" ? parts(tree) : [tree];
  if (!whole || !all.every((one) => head(one) === "Equal" && parts(one)[0] === name))
    return { is: tree, near: tree };
  const upTo = (most: number): Tree => [
    "Or",
    ...Array.from({ length: 2 * most + 1 }, (_, n) => n - most).flatMap((n) =>
      all.map((one) => fill(one, { [whole]: n })),
    ),
  ];
  return { is: upTo(TURNS), near: upTo(1) };
}

/** x = 2, x = 3 is a way to write x = 2 or x = 3. */
function asChoice(tree: Tree): Tree {
  const first = parts(tree)[0];
  return head(tree) === "List" &&
    parts(tree).every(
      (one) =>
        head(one) === "Equal" &&
        typeof parts(one)[0] === "string" &&
        parts(one)[0] === parts(first)[0],
    )
    ? ["Or", ...parts(tree)]
    : tree;
}

const isSystem = (tree: Tree): boolean =>
  head(tree) === "List" ||
  (head(tree) === "And" && parts(tree).every((one) => head(one) === "Equal")) ||
  (head(tree) === "Or" && parts(tree).some(isSystem));

/** The solutions of a system, a row with a value for each name. Null when it can't be told. */
function rowsIn(system: Tree, over: string[]): Tree[][] | null {
  if (head(system) === "Or") {
    const all = parts(system).map((one) => rowsIn(one, over));
    return all.some((one) => !one) ? null : all.flatMap((one) => one!);
  }
  const equations = head(system) === "Equal" ? [system] : parts(system);
  if (!equations.every((one) => head(one) === "Equal")) return null;
  // x = 2, y = 1 is its own solution.
  const written = over.map((name) => {
    const own = equations.filter((one) => parts(one)[0] === name);
    return own.length === 1 && names(parts(own[0])[1]).length === 0
      ? parts(own[0])[1]
      : null;
  });
  if (equations.length === over.length && written.every((one) => one !== null))
    return [written as Tree[]];
  const answer = solveSystem(equations, over);
  if (answer?.kind === "always") return answer.is ? null : [];
  if (answer?.kind !== "solutions" || answer.complex) return null;
  return answer.found.every((row) => row.every((one) => names(one).length === 0))
    ? answer.found
    : null;
}

function compareSystems(before: Tree, after: Tree): Verdict {
  const unknown: Verdict = { is: "unknown", tree: after };
  const over = [...new Set([...names(before), ...names(after)])];
  const [p, q] = [rowsIn(before, over), rowsIn(after, over)];
  if (!p || !q) return unknown;
  const fitsIn = (system: Tree, row: Tree[]) =>
    holds(system, Object.fromEntries(over.map((name, n) => [name, measure(row[n])])));
  const [lost, extra] = [
    p.map((row) => fitsIn(after, row)),
    q.map((row) => fitsIn(before, row)),
  ];
  if ([...lost, ...extra].includes(null)) return unknown;
  const wrong = [...lost, ...extra].includes(false);
  if (!wrong) return { is: "right", tree: after, rounded: false };
  const isNear = (row: Tree[]) =>
    p.some((own) =>
      own.every((one, n) => {
        const [exact, written] = [evaluate(one), evaluate(row[n])];
        return close(exact, written, 1e-12) || isRounded(exact, written);
      }),
    );
  if (p.length === q.length && q.every(isNear))
    return { is: "right", tree: after, rounded: true };
  const loses = lost.includes(false);
  const [row, others] = loses
    ? [p[lost.indexOf(false)], q]
    : [q[extra.indexOf(false)], p];
  // The name that shows it: the other line has no solution with this value.
  const n = row.findIndex(
    (one, at) =>
      !others.some((other) => close(evaluate(one), evaluate(other[at]), 1e-9)),
  );
  return n < 0
    ? unknown
    : {
        is: loses ? "loses" : "adds",
        tree: after,
        name: over[n],
        value: row[n],
        slip: null,
        ...(loses && extra.includes(false) ? { both: true } : {}),
      };
}

function isolated(tree: Tree): string | null {
  const one = ["Or", "And", "List"].includes(head(tree) ?? "") ? parts(tree)[0] : tree;
  const [left] = parts(one);
  return head(one) === "Equal" &&
    typeof left === "string" &&
    names(parts(one)[1]).length === 0
    ? left
    : null;
}

/** A place to look at, and whether it was found by trying, so that it can be off a little. */
interface Point {
  at: Tree;
  found: boolean;
}

function holdsAt(tree: Tree, name: string, { at, found }: Point): boolean | null {
  const own = measure(at);
  const by = found ? 1e-8 * Math.max(1, Math.abs(own.value)) : 0;
  const all = (by ? [0, by, -by] : [0]).map((more) =>
    holds(tree, {
      [name]: by
        ? near(own.value + more, 1e-9 * Math.max(1, Math.abs(own.value)))
        : own,
    }),
  );
  return all.includes(true) ? true : all.includes(null) ? null : false;
}

/** Values that say what a statement is about: its solutions, or the ends of where it holds. */
function pointsOf(tree: Tree, name: string): Point[] | null {
  const exactly = (all: Tree[]): Point[] =>
    all.map((at) => ({ at, found: typeof at === "number" && !isKept(at) }));
  switch (head(tree)) {
    case "Or":
    case "And": {
      const each = parts(tree).map((one) => pointsOf(one, name));
      if (each.some((one) => !one)) return null;
      const all = each.flatMap((one) => one!);
      if (head(tree) === "Or") return all;
      // Where both hold can be a small piece between the places that either is about.
      const sorted = all.map(({ at }) => evaluate(at)).sort((x, y) => x - y);
      const between = sorted.slice(1).map((x, n) => (x + sorted[n]) / 2);
      return [...all, ...between.map((at) => ({ at, found: false }))];
    }
    case "Equal": {
      const answer = solveEquation(tree, name);
      if (answer?.kind === "always")
        return exactly(answer.is ? [0.37, 1.21, 2.5, -0.9] : []);
      if (answer?.kind === "solutions" && answer.complex) return [];
      if (answer?.kind === "solutions")
        return exactly(
          answer.whole
            ? answer.found.flatMap(([one]) =>
                [-1, 0, 1].map((n) => fill(one, { [answer.whole!]: n })),
              )
            : answer.found.map(([one]) => one),
        );
      const f = compile(minus(parts(tree)[0], parts(tree)[1]));
      return rootsBetween((x) => f({ [name]: x }), -100, 100, 20_000)
        .filter((x) => fits(tree, { [name]: x }))
        .map((at) => ({ at, found: true }));
    }
    case "NotEqual":
      return null;
    default: {
      const answer = solveInequality(tree, name);
      if (!answer) return null;
      if (answer.kind === "always")
        return exactly(answer.is ? [-50, -1, 0, 1, 50] : []);
      if (answer.kind !== "ranges") return null;
      return answer.ranges.flatMap(([from, to]) => {
        const [low, high] = [evaluate(from.at), evaluate(to.at)];
        const ends = [from.at, to.at].filter((_, n) => Number.isFinite([low, high][n]));
        const width = ends.length === 2 ? high - low : 2;
        const [start, end] = [
          Number.isFinite(low) ? low : high - width,
          Number.isFinite(high) ? high : low + width,
        ];
        // The ends themselves, and places inside and outside.
        return [
          ...exactly(ends),
          ...[0.5, 0.01, 0.99, -0.01, 1.01, -20, 20, -1000, 1000].map((by) => ({
            at: start + by * (end - start),
            found: false,
          })),
        ];
      });
    }
  }
}

/** Whether one line is the other with both sides times a number. */
function multiples(a: Tree, b: Tree, name: string): boolean {
  // An inequality is looked at in enough places to see that it never holds.
  if (head(a) !== "Equal" && head(b) !== "Equal") return true;
  if (head(a) !== "Equal" || head(b) !== "Equal") return false;
  const apart = [a, b].map((one) => minus(parts(one)[0], parts(one)[1]));
  const by = [0.7, 1.9, -1.3, 4.1].map((x) =>
    over(
      measure(apart[0], { [name]: near(x) }),
      measure(apart[1], { [name]: near(x) }),
    ),
  );
  return by.every((one) => same(one, by[0]) === true);
}

function roundedTo(after: Tree, name: string, exact: Tree[]): boolean {
  const written = (
    ["Or", "List"].includes(head(after) ?? "") ? parts(after) : [after]
  ).map((one) =>
    head(one) === "Equal" && parts(one)[0] === name ? evaluate(parts(one)[1]) : NaN,
  );
  return (
    written.length === exact.length &&
    written.every((one) => exact.some((x) => isRounded(evaluate(x), one)))
  );
}

const MIRROR: Record<string, string> = {
  Less: "Greater",
  Greater: "Less",
  LessEqual: "GreaterEqual",
  GreaterEqual: "LessEqual",
};

function slipOf(
  before: Tree,
  after: Tree,
  name: string,
  value: Tree | null,
  lost: boolean,
  deep: boolean,
  about: About,
): Slip {
  const turned = MIRROR[head(after) ?? ""];
  if (
    turned &&
    !deep &&
    follows(before, [turned, ...parts(after)], true, about).is === "right"
  )
    return "turn";
  if (head(before) !== "Equal") return null;
  const [a, b] = parts(before);
  if (lost) {
    for (const [side, other] of [
      [a, b],
      [b, a],
    ])
      if (
        head(side) === "Power" &&
        typeof parts(side)[1] === "number" &&
        (parts(side)[1] as number) % 2 === 0 &&
        !names(other).includes(name)
      )
        return "other-root";
    if (head(a) === "Abs" || head(b) === "Abs") return "other-root";
    if (value !== null && head(after) === "Equal") {
      const x = evaluate(value);
      const apart = (tree: Tree) => compile(minus(parts(tree)[0], parts(tree)[1]));
      const [f, g] = [apart(before), apart(after)];
      const by = [0.71, 1.93, -1.37, 4.13].map(
        (at) => f({ [name]: at }) / (g({ [name]: at }) * (at - x)),
      );
      if (by.every((one) => Number.isFinite(one) && close(one, by[0], 1e-6)))
        return "divided";
    }
  } else if (hasHead(before, "Sqrt", "Root") && !hasHead(after, "Sqrt", "Root"))
    return "squared";
  if (movedWithoutSign(before, after)) return "sign";
  return null;
}

/** x + 3 = 5 to x = 5 + 3: turning one term's sign around makes it right. */
function movedWithoutSign(before: Tree, after: Tree): boolean {
  if (head(before) !== "Equal" || head(after) !== "Equal") return false;
  const f = compile(minus(parts(before)[0], parts(before)[1]));
  const sides = parts(after);
  return sides.some((side, s) => {
    const terms = head(side) === "Add" ? parts(side) : [side];
    return terms.some((_, n) => {
      const turned: Tree = [
        "Add",
        ...terms.map((one, m): Tree => (m === n ? ["Negate", one] : one)),
      ];
      const g = compile(
        minus(s === 0 ? turned : sides[0], s === 1 ? turned : sides[1]),
      );
      const values = (x: number) =>
        Object.fromEntries(
          names(["List", before, after]).map((one, m) => [one, x + m * 0.37]),
        );
      const by = [0.71, 1.93, -1.37, 4.13].map((x) => f(values(x)) / g(values(x)));
      return by.every((one) => Number.isFinite(one) && close(one, by[0], 1e-7));
    });
  });
}
