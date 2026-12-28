// Checks an answer by numbers before it shows: solutions are filled in, integrals differentiated
// back, and two forms of a formula compared at a few places.

import { evaluate, type Values } from "./evaluate.js";
import { isKept } from "./exact.js";
import {
  isLost,
  measure,
  near,
  negate,
  over,
  same,
  sum,
  times,
  type Near,
  type Places,
} from "./near.js";
import {
  fill,
  head,
  isMatrix,
  isRelation,
  names,
  parts,
  rowsOf,
  someTree,
  type Tree,
} from "./tree.js";

/** Places to look at: none is special, some lie below 0, and close to it. */
const PLACES = [
  0.37, 1.21, 2.83, -0.71, -1.93, 3.7, 0.11, 5.3, 0.83, -3.1, 1.77, 0.59, 7.9, -0.23,
];

/** Far away, where |x + 10| is no longer x + 10. */
const FAR_PLACES = [23.7, -17.3, 131.9, -204.1, 1002.3];

/** Values for the names, a different one for each. */
export function* places(of: string[], count = PLACES.length): Generator<Values> {
  for (let n = 0; n < count; n++)
    yield Object.fromEntries(
      of.map((name, m) => [name, PLACES[(n * (2 * m + 1) + 3 * m) % PLACES.length]]),
    );
}

/** The same to so many digits, for numbers that were found by trying. */
export const close = (a: number, b: number, by = 1e-7): boolean =>
  Number.isFinite(a) &&
  Number.isFinite(b) &&
  Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));

/** Where two formulas differ. */
export type Apart =
  /** With a cell, it is that one of a matrix, counted from 1. */
  | {
      by: "value";
      values: Values;
      left: number;
      right: number;
      cell: { row: number; column: number } | null;
    }
  /** Matrices with other numbers of rows and columns. */
  | { by: "size"; left: [number, number]; right: [number, number] };

/**
 * Looks at two formulas in the same places: true when they agree wherever both have a value,
 * and null when nobody can tell.
 */
export function compare(a: Tree, b: Tree, first: Values[] = []): Apart | true | null {
  const over = [...new Set([...names(a), ...names(b)])];
  const [x, y] = [cellsOf(a), cellsOf(b)];
  if (!x || !y) return null;
  const counted = [a, b].flatMap(countedUpTo);
  // Areas and sums by numbers take a while, so they are looked at in fewer places.
  const slow = [a, b].some((one) =>
    someTree(one, (at) => ["Sum", "Product", "Integrate"].includes(head(at) ?? "")),
  );
  const far = slow
    ? []
    : FAR_PLACES.map((_, n) =>
        Object.fromEntries(
          over.map((name, m) => [name, FAR_PLACES[(n + 2 * m) % FAR_PLACES.length]]),
        ),
      );
  const tries = over.length
    ? [...first, ...places(over, slow ? 5 : undefined), ...far]
    : [{}];
  let seen = 0;
  for (const [n, one] of tries.entries()) {
    // A sum to m only has a value for whole numbers.
    const values = Object.fromEntries(
      Object.entries(one).map(([name, value]) => [
        name,
        counted.includes(name) ? 1 + Math.round(Math.abs(value) * 2) : value,
      ]),
    );
    const at = Object.fromEntries(
      Object.entries(values).map(([name, value]) => [name, near(value)]),
    );
    const [left, right] = [x(at), y(at)];
    if (!left || !right) continue;
    const [one1, one2] = [left, right].map((rows): [number, number] => [
      rows.length,
      rows[0].length,
    ]);
    if (one1.some((size, n) => size !== one2[n]))
      return { by: "size", left: one1, right: one2 };
    let sure = true;
    for (const [r, row] of left.entries())
      for (const [c, cell] of row.entries()) {
        const equal = same(cell, right[r][c]);
        if (equal === false)
          return {
            by: "value",
            values,
            left: cell.value,
            right: right[r][c].value,
            cell: left.length * row.length > 1 ? { row: r + 1, column: c + 1 } : null,
          };
        if (equal === null) sure = false;
      }
    // At a round number two formulas can meet that have no other value in common.
    if (sure && n >= (over.length ? first.length : 0)) seen++;
  }
  if (lostDigits(a) || lostDigits(b)) return null;
  return seen >= (over.length ? 2 : 1) ? true : null;
}

/** Whether it was written with more digits than a number holds: the lost ones may be what differs. */
export const lostDigits = (tree: Tree): boolean =>
  someTree(tree, (at) => typeof at === "number" && Number.isInteger(at) && !isKept(at));

/** Whether two formulas are the same number everywhere we look. */
export function sameValue(a: Tree, b: Tree): boolean | null {
  const result = compare(a, b);
  return typeof result === "object" && result !== null ? false : result;
}

/** The letters in the bounds of a sum. */
function countedUpTo(tree: Tree): string[] {
  const own =
    head(tree) === "Sum" || head(tree) === "Product"
      ? parts(parts(tree)[1]).slice(1).flatMap(names)
      : [];
  return [...own, ...parts(tree).flatMap(countedUpTo)];
}

const hasMatrix = (tree: Tree): boolean => someTree(tree, isMatrix);

type Rows = Near[][];

/** A formula as rows of numbers: one row of one number when it holds no matrix. */
function cellsOf(tree: Tree): ((values: Places) => Rows | null) | null {
  if (!hasMatrix(tree)) return (values) => [[measure(tree, values)]];
  if (isMatrix(tree)) {
    const rows = rowsOf(tree);
    if (rows.length === 0 || rows.some((row) => row.length !== rows[0].length))
      return null;
    return (values) => rows.map((row) => row.map((one) => measure(one, values)));
  }
  const all = parts(tree).map(cellsOf);
  if (all.some((one) => !one)) return null;
  const at = (n: number, values: Places) => all[n]!(values);
  switch (head(tree)) {
    case "Determinant":
      return (values) => {
        const rows = at(0, values);
        return rows && [[determinant(rows)]];
      };
    case "Inverse":
      return (values) => inverse(at(0, values));
    case "Transpose":
      return (values) => {
        const rows = at(0, values);
        return rows && rows[0].map((_, c) => rows.map((row) => row[c]));
      };
    case "Negate":
      return (values) => at(0, values)?.map((row) => row.map(negate)) ?? null;
    case "Add":
      return (values) => all.map((one) => one!(values)).reduce(added);
    case "Multiply":
      return (values) => all.map((one) => one!(values)).reduce(product);
    case "Divide":
      return (values) => {
        const [a, b] = [at(0, values), at(1, values)];
        return a && b && isSingle(b)
          ? a.map((row) => row.map((one) => over(one, b[0][0])))
          : null;
      };
    case "Power": {
      const [, exponent] = parts(tree);
      if (
        typeof exponent !== "number" ||
        !Number.isInteger(exponent) ||
        exponent === 0 ||
        Math.abs(exponent) > 200
      )
        return null;
      return (values) => {
        const base = exponent < 0 ? inverse(at(0, values)) : at(0, values);
        let result = base;
        for (let n = 1; n < Math.abs(exponent); n++) result = product(result, base);
        return result;
      };
    }
    default:
      return null;
  }
}

/** A formula without names as rows of numbers. */
export const cellsAt = (tree: Tree): Rows | null => cellsOf(tree)?.({}) ?? null;

const isSingle = (rows: Rows): boolean => rows.length === 1 && rows[0].length === 1;

function added(a: Rows | null, b: Rows | null): Rows | null {
  if (!a || !b || a.length !== b.length || a[0].length !== b[0].length) return null;
  return a.map((row, r) => row.map((one, c) => sum([one, b[r][c]])));
}

function product(a: Rows | null, b: Rows | null): Rows | null {
  if (!a || !b) return null;
  if (isSingle(a)) return b.map((row) => row.map((one) => times(one, a[0][0])));
  if (isSingle(b)) return a.map((row) => row.map((one) => times(one, b[0][0])));
  if (a[0].length !== b.length) return null;
  return a.map((row) =>
    b[0].map((_, c) => sum(row.map((one, n) => times(one, b[n][c])))),
  );
}

/** Past this size it takes too long to work out. */
const LARGEST = 7;
const LOST: Near = { value: NaN, off: Infinity, exact: null };

function determinant(rows: Rows): Near {
  if (rows.some((row) => row.length !== rows.length) || rows.length > LARGEST)
    return LOST;
  if (rows.length === 1) return rows[0][0];
  return sum(
    rows[0].map((one, c) => {
      const rest = determinant(
        rows.slice(1).map((row) => row.filter((_, n) => n !== c)),
      );
      return times(c % 2 ? negate(one) : one, rest);
    }),
  );
}

function inverse(rows: Rows | null): Rows | null {
  if (!rows) return null;
  const whole = determinant(rows);
  if (!Number.isFinite(over(near(1), whole).value)) return null;
  if (rows.length === 1) return [[over(near(1), whole)]];
  return rows.map((_, r) =>
    rows.map((_, c) => {
      const rest = determinant(
        rows.filter((_, n) => n !== c).map((row) => row.filter((_, n) => n !== r)),
      );
      return over((r + c) % 2 ? negate(rest) : rest, whole);
    }),
  );
}

/**
 * Whether a statement holds, with numbers that say how far off they can be. Null when nobody can
 * tell.
 */
export function holds(relation: Tree, values: Places): boolean | null {
  const all = parts(relation);
  const kind = head(relation);
  if (kind === "And" || kind === "List" || kind === "Or") {
    const each = all.map((one) => holds(one, values));
    const settles = kind === "Or";
    if (each.includes(settles)) return settles;
    return each.includes(null) ? null : !settles;
  }
  if (!isRelation(relation) || all.length !== 2) return null;
  const [a, b] = all.map((side) => measure(side, values));
  // With no value on a side nothing holds.
  if ([a, b].some((one) => Number.isNaN(one.value) && !isLost(one))) return false;
  const equal = same(a, b);
  if (equal === null) return null;
  switch (kind) {
    case "Equal":
      return equal;
    case "NotEqual":
      return !equal;
    case "Less":
      return !equal && a.value < b.value;
    case "Greater":
      return !equal && a.value > b.value;
    case "LessEqual":
      return equal || a.value < b.value;
    case "GreaterEqual":
      return equal || a.value > b.value;
    default:
      return null;
  }
}

/** Whether a value solves an equation or keeps to an inequality. Null when it can't be told. */
export function fits(relation: Tree, values: Values): boolean | null {
  const all = parts(relation);
  switch (head(relation)) {
    case "And":
    case "List":
      return all.every((one) => fits(one, values));
    case "Or":
      return all.some((one) => fits(one, values));
  }
  const [a, b] = all.map((side) => evaluate(side, values));
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  // Rounding grows with the numbers that go into a side, not only with what comes out.
  const equal = close(a, b, 1e-7);
  switch (head(relation)) {
    case "Equal":
      return equal;
    case "NotEqual":
      return !equal;
    case "Less":
      return !equal && a < b;
    case "Greater":
      return !equal && a > b;
    case "LessEqual":
      return equal || a < b;
    case "GreaterEqual":
      return equal || a > b;
    default:
      return null;
  }
}

/** Fills a solution in, at a few places when other letters or a whole number are left in it. */
export function solves(
  equations: Tree[],
  solution: Record<string, Tree>,
  whole: string | null,
): boolean | null {
  const filled = equations.map((one) => fill(one, solution));
  const left = [...new Set(filled.flatMap(names))];
  if (left.length === 0) return filled.every((one) => fits(one, {}));
  let seen = 0;
  for (const values of places(left)) {
    if (whole) values[whole] = Math.round(values[whole]);
    const sides = filled.flatMap((one) =>
      parts(one).map((side) => evaluate(side, values)),
    );
    // With these values it has no real solution at all.
    if (sides.some((one) => !Number.isFinite(one))) continue;
    if (!filled.every((one) => fits(one, values))) return false;
    seen++;
  }
  return seen >= 1 ? true : null;
}
