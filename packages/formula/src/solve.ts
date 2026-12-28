// Solves equations, systems and inequalities. Compute Engine finds the candidates; every one is
// filled in, and a look at the numbers shows whether any is missing.

import type { Expression } from "@cortex-js/compute-engine";
import { attempt, box, easiest, fromEngine, neat } from "./ce.js";
import { close, fits, sameValue, solves } from "./check.js";
import { compile, evaluate, rootsBetween } from "./evaluate.js";
import { conditionsOf } from "./holds.js";
import { isolate } from "./isolate.js";
import { isTooLarge } from "./near.js";
import type { Answer, End, Range } from "./task.js";
import {
  fill,
  hasHead,
  head,
  isBranch,
  minus,
  names,
  parts,
  someTree,
  type Tree,
} from "./tree.js";

/** How far to both sides of 0 the look by numbers goes. */
export const FAR = 100;

/** The shortest of the ways to write the same number. */
export function easy(tree: Tree): Tree {
  if (isTooLarge(tree)) return tree;
  const boxed = attempt(() => box(tree));
  const all = [
    neat(tree),
    fromEngine(boxed && attempt(() => boxed.simplify())),
    fromEngine(boxed && attempt(() => boxed.evaluate())),
  ];
  return (
    easiest(all.filter((one) => one !== null && sameValue(one, tree) !== false)) ?? tree
  );
}

/** 18/5 is 3.6 to someone who wrote 0.5x + 1.2 = 3. */
export function asWritten(tree: Tree, asked: Tree): Tree {
  if (!someTree(asked, (at) => typeof at === "number" && !Number.isInteger(at)))
    return tree;
  const value = evaluate(tree);
  const short = Number(value.toPrecision(8));
  return Number.isFinite(value) && Math.abs(short - value) < 1e-13 * Math.abs(value)
    ? short
    : tree;
}

/** What Compute Engine finds for a name, filled in nowhere yet. */
export function candidates(equation: Tree, name: string): Tree[] {
  const found = attempt(() => box(equation).solve(name));
  if (!Array.isArray(found)) return [];
  return (found as unknown as Expression[]).flatMap((one) => {
    const tree = fromEngine(one);
    return tree === null || names(tree).includes(name) ? [] : [easy(tree)];
  });
}

export function solveEquation(equation: Tree, name: string): Answer | null {
  const [left, right] = parts(equation);
  const others = names(equation).filter((one) => one !== name);
  if (!names(equation).includes(name)) return trueOrNot(equation);
  // Compute Engine would work on it for minutes.
  if (isTooLarge(equation)) return null;
  if (sameValue(left, right) === true)
    return { kind: "always", is: true, holds: conditionsOf(equation) };

  // x² = x² + 1: the sides are always the same distance apart.
  if (
    others.length === 0 &&
    sameValue(minus(left, right), distance(equation, name)) === true
  )
    return { kind: "always", is: false, holds: [] };

  const own = isolate(equation, name);
  // √x = −2: what is asked for is never below 0.
  if (own?.solutions.length === 0) return { kind: "always", is: false, holds: [] };
  const all = [...(own?.solutions ?? []), ...(own ? [] : candidates(equation, name))];
  if (others.length > 0) {
    const found = all.filter(
      (one) => solves([equation], { [name]: one }, null) !== false,
    );
    return found.length === 0 ? null : solutions(name, found, { checked: true });
  }

  const real = distinct(
    all.filter(
      (one) =>
        Number.isFinite(evaluate(one)) && solves([equation], { [name]: one }, null),
    ),
  );
  const period = periodOf(equation, name);
  const f = compile(minus(left, right));
  const at = (x: number) => f({ [name]: x });
  if (period) {
    const family = familyOf(at, period, real, name);
    if (family) return family;
  }
  const seen = rootsBetween(at, -FAR, FAR, 12_000).filter((x) =>
    fits(equation, { [name]: x }),
  );
  const missing = seen.filter(
    (x) => !real.some((one) => close(evaluate(one), x, 1e-6)),
  );
  if (missing.length > 0) return null;
  if (real.length > 0)
    return solutions(
      name,
      real.map((one) => asWritten(one, equation)),
      { checked: true },
    );
  // No root in sight. The complex ones, when Compute Engine has them.
  const complex = all.filter((one) => solvesComplex(equation, name, one));
  if (complex.length > 0)
    return solutions(name, complex, { checked: true, complex: true });
  return null;
}

const distance = (equation: Tree, name: string): Tree => {
  const [left, right] = parts(equation);
  const value = evaluate(minus(left, right), { [name]: 1.3 });
  // 0 where there is a root, or it isn't a distance at all.
  return Math.abs(value) > 1e-6 ? value : "PositiveInfinity";
};

/** When all else fails: the solutions as numbers. */
export function solveByNumbers(equation: Tree, name: string): Answer | null {
  const [left, right] = parts(equation);
  if (names(equation).some((one) => one !== name)) return null;
  const f = compile(minus(left, right));
  const seen = rootsBetween((x) => f({ [name]: x }), -FAR, FAR, 40_000).filter((x) =>
    fits(equation, { [name]: x }),
  );
  if (seen.length > 12) return null;
  const found = seen.map((x) => Number(x.toPrecision(12)));
  return {
    kind: "solutions",
    names: [name],
    found: found.map((x) => [x]),
    approx: found.map((x) => [Number.isInteger(x) ? null : x]),
    whole: null,
    complex: false,
    between: [-FAR, FAR],
    checked: true,
  };
}

function trueOrNot(equation: Tree): Answer | null {
  const [left, right] = parts(equation);
  const same = sameValue(left, right);
  return same === null ? null : { kind: "always", is: same, holds: [] };
}

export function solutions(
  name: string,
  found: Tree[],
  more: Partial<Extract<Answer, { kind: "solutions" }>> = {},
): Answer {
  const order = more.whole
    ? found
    : [...found].sort((a, b) => (evaluate(a) || 0) - (evaluate(b) || 0));
  return {
    kind: "solutions",
    names: [name],
    found: order.map((one) => [one]),
    approx: order.map((one) => [approxOf(one)]),
    whole: null,
    complex: false,
    between: null,
    checked: false,
    ...more,
  };
}

/** The number behind an exact answer; null when it holds letters, or is a plain number itself. */
export function approxOf(tree: Tree): number | null {
  if (typeof tree === "number") return null;
  const value = evaluate(tree);
  return Number.isFinite(value) ? value : null;
}

export function distinct(all: Tree[]): Tree[] {
  const kept: Tree[] = [];
  for (const one of all)
    if (!kept.some((other) => close(evaluate(one), evaluate(other), 1e-9)))
      kept.push(one);
  return kept;
}

function solvesComplex(equation: Tree, name: string, value: Tree): boolean {
  if (
    !hasHead(value, "Sqrt", "Power") &&
    !someTree(value, (at) => at === "ImaginaryUnit")
  )
    return false;
  const [left, right] = parts(fill(equation, { [name]: value }));
  const rest = attempt(() => box(minus(left, right)).N());
  return !!rest && Math.abs(Number(rest.re)) < 1e-7 && Math.abs(Number(rest.im)) < 1e-7;
}

// Equations of sines and cosines, which repeat.

/** How often each function repeats in its own argument, in halves of a full turn. */
const TURN: Record<string, number> = { Sin: 2, Cos: 2, Sec: 2, Csc: 2, Tan: 1, Cot: 1 };

/** After how many times π the equation repeats, as [p, q] for p/q, or null when it doesn't. */
function periodOf(tree: Tree, name: string): [number, number] | null {
  let period: [number, number] | null = null;
  let whole = true;
  const visit = (at: Tree) => {
    if (!isBranch(at) || !names(at).includes(name)) {
      if (at === name) whole = false;
      return;
    }
    const turn = TURN[at[0]];
    if (!turn) return parts(at).forEach(visit);
    const speed = speedOf(at[1], name);
    if (!speed) whole = false;
    else {
      const [p, q] = [turn * speed[1], speed[0]];
      const own: [number, number] = [p / gcd(p, q), q / gcd(p, q)];
      period = period ? shared(period, own) : own;
    }
  };
  visit(tree);
  return whole ? period : null;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/** The shortest stretch that both fit in a whole number of times. */
function shared([a, b]: [number, number], [c, d]: [number, number]): [number, number] {
  const above = (a * d * (c * b)) / gcd(a * d, c * b);
  const below = b * d;
  return [above / gcd(above, below), below / gcd(above, below)];
}

/** The 3 in sin(3x + 1), as [3, 1], or null when it isn't a line. */
function speedOf(tree: Tree, name: string): [number, number] | null {
  const f = compile(tree);
  const at = (x: number) => f({ [name]: x });
  const speed = at(1) - at(0);
  if (![2, -3, 0.5, 7.3].every((x) => close(at(x), at(0) + speed * x, 1e-10)))
    return null;
  for (let q = 1; q <= 12; q++) {
    const p = Math.round(speed * q);
    if (p !== 0 && close(p / q, speed, 1e-10)) return [Math.abs(p), q];
  }
  return null;
}

const timesPi = (p: number, q: number): Tree => {
  const above: Tree = p === 1 ? "Pi" : ["Multiply", p, "Pi"];
  return q === 1 ? above : ["Divide", above, q];
};

/** A number as a fraction of π that people know, such as 5π/6, or null. */
export function partOfPi(value: number): Tree | null {
  if (Math.abs(value) < 1e-9) return 0;
  for (const q of [1, 2, 3, 4, 5, 6, 8, 10, 12]) {
    const p = Math.round((value / Math.PI) * q);
    if (p !== 0 && gcd(p, q) === 1 && Math.abs((p * Math.PI) / q - value) < 1e-9)
      return p < 0 ? ["Negate", timesPi(-p, q)] : timesPi(p, q);
  }
  return null;
}

/** All solutions of an equation that repeats: those in one turn, plus any number of turns. */
function familyOf(
  f: (x: number) => number,
  [p, q]: [number, number],
  exact: Tree[],
  name: string,
): Answer | null {
  let turn = (p * Math.PI) / q;
  let turnOf: [number, number] = [p, q];
  // A little early, so that a root at 0 is seen once and one at the end not at all.
  const start = -1e-3;
  let seen = rootsBetween(f, start - 0.01, start + turn + 0.01, 6000).filter(
    (x) => x >= start && x < start + turn && Math.abs(f(x)) < 1e-6,
  );
  if (seen.length === 0) return null;
  // sin x = 0 has 0 and π in every turn of 2π: that is every π.
  for (let n = seen.length; n > 1; n--) {
    if (seen.length % n !== 0) continue;
    const step = turn / n;
    const same = seen.every((x) =>
      seen.some((y) => Math.abs(((x + step - start) % turn) + start - y) < 1e-6),
    );
    if (!same) continue;
    seen = seen.slice(0, seen.length / n);
    turnOf = [p / gcd(p, q * n), (q * n) / gcd(p, q * n)];
    turn = step;
    break;
  }
  const whole = name === "n" ? "k" : "n";
  const found = seen.map((x): Tree | null => {
    const base =
      partOfPi(x) ??
      exact
        .map((one): Tree => {
          // The same solution in this turn.
          const turns = Math.round((x - evaluate(one)) / turn);
          if (!turns) return one;
          const full = timesPi(Math.abs(turns) * turnOf[0], turnOf[1]);
          return neat(["Add", one, turns < 0 ? ["Negate", full] : full]);
        })
        .find((one) => Math.abs(evaluate(one) - x) < 1e-6);
    if (base === undefined) return null;
    const [above, below] = turnOf;
    const times: Tree =
      above === 1 ? ["Multiply", "Pi", whole] : ["Multiply", above, "Pi", whole];
    const turns: Tree = below === 1 ? times : ["Divide", times, below];
    return base === 0 ? turns : neat(["Add", base, turns]);
  });
  if (found.some((one) => one === null)) return null;
  return solutions(name, found as Tree[], { whole, checked: true });
}

// Systems

export function solveSystem(equations: Tree[], over: string[]): Answer | null {
  if (clash(equations, over)) return { kind: "always", is: false, holds: [] };
  const found = attempt(() => box(["List", ...equations]).solve(over)) as unknown;
  if (!found) return null;
  const rows = (Array.isArray(found) ? found : [found]) as Record<string, Expression>[];
  const trees = rows.map((row) =>
    over.map((name) => {
      const tree = row && typeof row === "object" ? fromEngine(row[name]) : null;
      return tree === null ? null : easy(tree);
    }),
  );
  if (trees.length === 0 || trees.some((row) => row.some((one) => one === null)))
    return null;
  return systemAnswer(equations, over, trees as Tree[][]);
}

/** Whether equations of the first degree with only numbers contradict each other. */
function clash(equations: Tree[], over: string[]): boolean {
  const rows: number[][] = [];
  for (const equation of equations) {
    if (names(equation).some((name) => !over.includes(name))) return false;
    const f = compile(minus(parts(equation)[0], parts(equation)[1]));
    const at = (values: number[]) =>
      f(Object.fromEntries(over.map((name, n) => [name, values[n]])));
    const base = at(over.map(() => 0));
    const row = over.map((_, n) => at(over.map((_, m) => (m === n ? 1 : 0))) - base);
    const straight = [1.7, -2.3].every((by) => {
      const values = over.map((_, n) => by + n * 0.9);
      return close(
        at(values),
        row.reduce((sum, one, n) => sum + one * values[n], base),
        1e-9,
      );
    });
    if (!straight) return false;
    rows.push([...row, -base]);
  }
  // Down to steps: a row 0 = 3 is a contradiction.
  let top = 0;
  for (let c = 0; c < over.length && top < rows.length; c++) {
    const best = rows
      .map((row, n) => [n < top ? -1 : Math.abs(row[c]), n])
      .sort((a, b) => b[0] - a[0])[0];
    if (best[0] < 1e-9) continue;
    [rows[top], rows[best[1]]] = [rows[best[1]], rows[top]];
    for (let r = top + 1; r < rows.length; r++) {
      const by = rows[r][c] / rows[top][c];
      rows[r] = rows[r].map((one, n) => one - by * rows[top][n]);
    }
    top++;
  }
  return rows.slice(top).some((row) => Math.abs(row[over.length]) > 1e-9);
}

export function systemAnswer(
  equations: Tree[],
  over: string[],
  rows: Tree[][],
): Answer | null {
  const right = rows.filter(
    (row) =>
      solves(
        equations,
        Object.fromEntries(over.map((name, n) => [name, row[n]])),
        null,
      ) !== false,
  );
  if (right.length === 0) return null;
  return {
    kind: "solutions",
    names: over,
    found: right,
    approx: right.map((row) => row.map(approxOf)),
    whole: null,
    complex: false,
    between: null,
    checked: true,
  };
}

// Inequalities

/** Where an inequality holds: the ends are where the sides meet or one stops to exist. */
export function solveInequality(relation: Tree, name: string): Answer | null {
  if (names(relation).some((one) => one !== name)) return null;
  const all =
    head(relation) === "And" || head(relation) === "Or" ? parts(relation) : [relation];
  const ends: Tree[] = [];
  for (const one of all) {
    const [left, right] = parts(one);
    if (periodOf(one, name)) return null;
    for (const equation of [
      ["Equal", left, right] as Tree,
      ...edgesOf(one).map((edge): Tree => ["Equal", edge, 0]),
    ]) {
      if (!names(equation).includes(name)) continue;
      const answer = solveEquation(equation, name) ?? solveByNumbers(equation, name);
      if (answer?.kind === "solutions" && !answer.complex)
        ends.push(...answer.found.map(([tree]) => tree));
    }
  }
  const sorted = distinct(ends).sort((a, b) => evaluate(a) - evaluate(b));
  const at = sorted.map((one) => evaluate(one));
  const holds = (x: number) => fits(relation, { [name]: x }) === true;
  const inside = [
    at.length ? at[0] - 1 : 0,
    ...at.slice(1).map((x, n) => (at[n] + x) / 2),
    ...(at.length ? [at[at.length - 1] + 1] : []),
  ].map(holds);
  // The look by numbers has to say the same everywhere, or an end is missing.
  for (let x = -FAR + 0.0137; x < FAR; x += 0.0731) {
    if (at.some((end) => Math.abs(end - x) < 1e-6)) continue;
    if (holds(x) !== inside[at.filter((end) => end < x).length]) return null;
  }
  const ranges: Range[] = [];
  let open: End | null = inside[0] ? { at: "NegativeInfinity", in: false } : null;
  sorted.forEach((tree, n) => {
    const own = holds(at[n]);
    const after = inside[n + 1];
    if (open && !(own && after)) {
      ranges.push([open, { at: tree, in: own }]);
      open = null;
      if (after) open = { at: tree, in: false };
    } else if (!open && after) open = { at: tree, in: own };
    else if (!open && own)
      ranges.push([
        { at: tree, in: true },
        { at: tree, in: true },
      ]);
  });
  if (open) ranges.push([open, { at: "PositiveInfinity", in: false }]);
  if (ranges.length === 0) return { kind: "always", is: false, holds: [] };
  if (
    ranges.length === 1 &&
    ranges[0][0].at === "NegativeInfinity" &&
    ranges[0][1].at === "PositiveInfinity"
  )
    return { kind: "always", is: true, holds: [] };
  return { kind: "ranges", name, ranges };
}

/** What is 0 where a formula stops to exist: what it divides by, what a root or logarithm is of. */
function edgesOf(tree: Tree): Tree[] {
  return conditionsOf(tree).map((one) => parts(one)[0]);
}
