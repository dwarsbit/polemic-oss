// Works out a formula at given values, without Compute Engine or the server: it draws the plots
// and checks what those two answer. Real numbers only; a value that doesn't exist is NaN.

import { CONSTANTS, head, isBranch, parts, piecesOf, type Tree } from "./tree.js";

export type Values = Record<string, number>;
type Run = (values: Values) => number;

const ONE: Record<string, (x: number) => number> = {
  Sin: Math.sin,
  Cos: Math.cos,
  Tan: Math.tan,
  Cot: (x) => 1 / Math.tan(x),
  Sec: (x) => 1 / Math.cos(x),
  Csc: (x) => 1 / Math.sin(x),
  Arcsin: Math.asin,
  Arccos: Math.acos,
  Arctan: Math.atan,
  Sinh: Math.sinh,
  Cosh: Math.cosh,
  Tanh: Math.tanh,
  Arsinh: Math.asinh,
  Arcosh: Math.acosh,
  Artanh: Math.atanh,
  Ln: (x) => (x > 0 ? Math.log(x) : NaN),
  Abs: Math.abs,
  Sqrt: (x) => (x >= 0 ? Math.sqrt(x) : NaN),
  Floor: Math.floor,
  Ceil: Math.ceil,
  Factorial: (x) => gamma(x + 1),
  Gamma: gamma,
  Erf: erf,
};

/** Lanczos; exact for the whole numbers that fit. */
export function gamma(x: number): number {
  if (Number.isInteger(x)) {
    if (x <= 0 || x > 171) return x > 171 ? Infinity : NaN;
    let product = 1;
    for (let n = 2; n < x; n++) product *= n;
    return product;
  }
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  const G = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  const at = x - 1;
  let sum = G[0];
  for (let n = 1; n < 9; n++) sum += G[n] / (at + n);
  const t = at + 7.5;
  return Math.sqrt(2 * Math.PI) * t ** (at + 0.5) * Math.exp(-t) * sum;
}

/** The series near 0, a continued fraction further out. */
export function erf(x: number): number {
  const z = Math.abs(x);
  if (z > 6) return Math.sign(x);
  if (z < 2.5) {
    let term = z;
    let sum = z;
    for (let n = 1; Math.abs(term) > 1e-17 * sum && n < 200; n++) {
      term *= (-z * z) / n;
      sum += term / (2 * n + 1);
    }
    return Math.sign(x) * (2 / Math.sqrt(Math.PI)) * sum;
  }
  let tail = 0;
  for (let n = 60; n > 0; n--) tail = n / 2 / (z + tail);
  return Math.sign(x) * (1 - Math.exp(-z * z) / (Math.sqrt(Math.PI) * (z + tail)));
}

/** A power as school has it: an odd root of a negative number exists, an even one doesn't. */
export function power(base: number, exponent: number, root: number | null): number {
  if (base < 0 && root !== null && root % 2 === 1) {
    const size = (-base) ** exponent;
    return Math.round(exponent * root) % 2 === 0 ? size : -size;
  }
  if (base === 0 && exponent < 0) return NaN;
  // 0⁰ has no value: x^0 at 0 is a hole.
  if (base === 0 && exponent === 0) return NaN;
  return base ** exponent;
}

/** The q of an exponent written as p/q, or null. */
export function rootOf(exponent: Tree): number | null {
  if (head(exponent) === "Negate") return rootOf(parts(exponent)[0]);
  if (head(exponent) !== "Divide") return null;
  const [p, q] = parts(exponent);
  return Number.isInteger(p) && Number.isInteger(q) ? Math.abs(q as number) : null;
}

/** A formula as a function of the values of its names. A part it can't work out gives NaN. */
export function compile(tree: Tree): Run {
  if (typeof tree === "number") return () => tree;
  if (typeof tree === "string") {
    if (tree in CONSTANTS) {
      const value = CONSTANTS[tree];
      return () => value;
    }
    return (values) => values[tree] ?? NaN;
  }
  const kind = tree[0];
  const one = ONE[kind];
  if (one) {
    const x = compile(tree[1]);
    return (values) => one(x(values));
  }
  if (["D", "Integrate", "Sum", "Product", "Limit"].includes(kind)) return work(tree);
  if (kind === "Which") {
    const pieces = piecesOf(tree).map(({ where, is }) => ({
      holds: where === null ? () => true : test(where),
      run: compile(is),
    }));
    return (values) => pieces.find(({ holds }) => holds(values))?.run(values) ?? NaN;
  }
  const runs = parts(tree)
    .filter((part) => !isBranch(part) || part[0] !== "List")
    .map(compile);
  const [a, b] = runs as [Run, Run];
  switch (kind) {
    case "Add":
      return (values) => {
        let sum = 0;
        for (const run of runs) sum += run(values);
        return sum;
      };
    case "Multiply":
      return (values) => {
        let product = 1;
        for (const run of runs) product *= run(values);
        return product;
      };
    case "Negate":
      return (values) => -a(values);
    case "Divide":
      return (values) => {
        const below = b(values);
        return below === 0 ? NaN : a(values) / below;
      };
    case "Power": {
      const root = rootOf(tree[2]);
      // Written as a power, x⁰ is 1 wherever the exponent is the number 0.
      if (tree[2] === 0) return (values) => (Number.isNaN(a(values)) ? NaN : 1);
      return (values) => power(a(values), b(values), root);
    }
    case "Root":
      return (values) => {
        const degree = b(values);
        return power(a(values), 1 / degree, Number.isInteger(degree) ? degree : null);
      };
    case "Log":
      return (values) => {
        const x = a(values);
        const base = b ? b(values) : 10;
        return x > 0 && base > 0 && base !== 1 ? Math.log(x) / Math.log(base) : NaN;
      };
    case "Binomial":
      return (values) => {
        const n = a(values);
        const k = b(values);
        return Math.round(gamma(n + 1) / (gamma(k + 1) * gamma(n - k + 1)));
      };
    case "GCD":
      return (values) => runs.map((run) => Math.abs(run(values))).reduce(gcd);
    case "LCM":
      return (values) =>
        runs
          .map((run) => Math.abs(run(values)))
          .reduce((x, y) => (x * y) / (gcd(x, y) || 1));
    case "Mod":
      return (values) => {
        const m = b(values);
        return ((a(values) % m) + m) % m;
      };
    default:
      return () => NaN;
  }
}

/**
 * Whether a relation holds at given values. Numbers that only differ in their last digits count as
 * equal, so that a place that was worked out lies on the side it was written on.
 */
export function test(tree: Tree): (values: Values) => boolean {
  const kind = head(tree);
  if (kind === "And" || kind === "Or") {
    const all = parts(tree).map(test);
    return kind === "And"
      ? (values) => all.every((one) => one(values))
      : (values) => all.some((one) => one(values));
  }
  const [a, b] = parts(tree).map(compile);
  if (!a || !b) return () => false;
  return (values) => {
    const [left, right] = [a(values), b(values)];
    if (Number.isNaN(left) || Number.isNaN(right)) return false;
    const same =
      left === right ||
      Math.abs(left - right) <= 1e-12 * Math.max(1, Math.abs(left), Math.abs(right));
    switch (kind) {
      case "Equal":
        return same;
      case "NotEqual":
        return !same;
      case "Less":
        return !same && left < right;
      case "LessEqual":
        return same || left < right;
      case "Greater":
        return !same && left > right;
      case "GreaterEqual":
        return same || left > right;
      default:
        return false;
    }
  };
}

const gcd = (a: number, b: number): number => (b < 1e-9 ? a : gcd(b, a % b));

export const evaluate = (tree: Tree, values: Values = {}): number =>
  compile(tree)(values);

/** A derivative, an integral with bounds, a sum or a limit, by numbers alone. */
function work(tree: Tree): Run {
  const [body, over, at, side] = parts(tree);
  const kind = head(tree);
  const f = compile(body);
  if (kind === "D") return (values) => slope(f, over as string, values);
  if (kind === "Limit") {
    const to = compile(at);
    return (values) =>
      limitOf((x) => f({ ...values, [over as string]: x }), to(values), side as number);
  }
  if (!isBranch(over)) return () => NaN;
  const name = over[1] as string;
  const from = compile(over[2]);
  const to = compile(over[3]);
  if (kind === "Integrate")
    return (values) =>
      areaUnder((x) => f({ ...values, [name]: x }), from(values), to(values));
  return (values) =>
    totalOf(
      (n) => f({ ...values, [name]: n }),
      from(values),
      to(values),
      kind === "Product",
    ).value;
}

/** A value found by trying, and how far off that can be. */
export interface Found {
  value: number;
  off: number;
}
const NOTHING: Found = { value: NaN, off: 0 };

/** The terms from one number to another added up, or multiplied. */
export function totalOf(
  f: (n: number) => number,
  from: number,
  to: number,
  product: boolean,
): Found {
  const start = Math.round(from);
  const last = Number.isFinite(to) ? Math.round(to) : start + 8000;
  if (Number.isNaN(to) || last - start > 100_000) return NOTHING;
  let total = product ? 1 : 0;
  let size = 0;
  const seen: number[] = [];
  for (let n = start; n <= last; n++) {
    const term = f(n);
    total = product ? total * term : total + term;
    size += Math.abs(product ? total : term);
    if (n - start === 2000 || n - start === 4000 || n === last) seen.push(total);
  }
  return Number.isFinite(to)
    ? { value: total, off: 1e-15 * size }
    : endless(seen as [number, number, number]);
}

/** Where an endless sum goes, from what it is after 2,000, 4,000 and 8,000 terms. */
function endless([a, b, c]: [number, number, number]): Found {
  const [first, second] = [b - a, c - b];
  if (Math.abs(second) <= 1e-13 * Math.max(1, Math.abs(c)))
    return { value: c, off: 1e-11 * Math.max(1, Math.abs(c)) };
  const ratio = second / first;
  if (!Number.isFinite(ratio)) return NOTHING;
  // Each stretch adds as much as the one before: there is no end to it.
  if (ratio > 0.97) return { value: Math.sign(second) * Infinity, off: 0 };
  return {
    value: c + (second * ratio) / (1 - ratio),
    off: 0.05 * Math.abs(second) + 1e-11 * Math.abs(c),
  };
}

/**
 * The slope at a point, from both sides, with two step sizes to cancel the largest error.
 * With `wide` other than 1 it is tried with other steps.
 */
export function slope(f: Run, name: string, values: Values, wide = 1): number {
  const x = values[name] ?? NaN;
  const by = (h: number) =>
    (f({ ...values, [name]: x + h }) - f({ ...values, [name]: x - h })) / (2 * h);
  const h = wide * 1e-3 * Math.max(1, Math.abs(x)) ** 0.5;
  return (4 * by(h / 2) - by(h)) / 3;
}

/** The area under a curve, by the double exponential rule, which copes with ends at infinity. */
export function areaUnder(f: (x: number) => number, from: number, to: number): number {
  const { value, off } = areaFound(f, from, to);
  // The two tries don't agree: the area doesn't exist, or the curve swings too much to say.
  return off <= 1e-6 * Math.max(1, Math.abs(value)) ? value : NaN;
}

/** The area, and how much it changes when it is looked at more closely. */
export function areaFound(f: (x: number) => number, from: number, to: number): Found {
  if (Number.isNaN(from) || Number.isNaN(to)) return NOTHING;
  if (from === to) return { value: 0, off: 0 };
  if (from > to) {
    const { value, off } = areaFound(f, to, from);
    return { value: -value, off };
  }
  const half = Math.PI / 2;
  let place: (t: number) => [x: number, weight: number];
  if (Number.isFinite(from) && Number.isFinite(to)) {
    const middle = (from + to) / 2;
    const radius = (to - from) / 2;
    place = (t) => {
      const u = half * Math.sinh(t);
      return [
        middle + radius * Math.tanh(u),
        (radius * half * Math.cosh(t)) / Math.cosh(u) ** 2,
      ];
    };
  } else if (Number.isFinite(from) || Number.isFinite(to)) {
    const sign = Number.isFinite(from) ? 1 : -1;
    const start = Number.isFinite(from) ? from : to;
    place = (t) => {
      const x = Math.exp(half * Math.sinh(t));
      return [start + sign * x, x * half * Math.cosh(t)];
    };
  } else {
    place = (t) => {
      const u = half * Math.sinh(t);
      return [Math.sinh(u), Math.cosh(u) * half * Math.cosh(t)];
    };
  }
  const sum = (step: number) => {
    let total = 0;
    for (let n = Math.round(-4 / step); n * step <= 4; n++) {
      const [x, weight] = place(n * step);
      const y = f(x);
      // The ends themselves may have no value.
      if (Number.isFinite(y) && Number.isFinite(weight)) total += y * weight;
    }
    return total * step;
  };
  const fine = sum(1 / 64);
  return { value: fine, off: Math.abs(sum(1 / 32) - fine) };
}

/** Where a function goes near a point: side 1 from the right, −1 from the left, 0 or none both. */
export const limitOf = (
  f: (x: number) => number,
  at: number,
  side: number | undefined,
): number => limitFound(f, at, side).value;

/** The same, with how far off it can be and the last place it was looked at. */
export function limitFound(
  f: (x: number) => number,
  at: number,
  side: number | undefined,
  closest = 1e-5,
): Found & { by: number } {
  const near = (sign: number) => {
    const place = (step: number) =>
      Number.isFinite(at) ? at + sign * step : Math.sign(at) / step;
    const by = place(closest);
    const [a, b, c] = [f(place(100 * closest)), f(place(10 * closest)), f(by)];
    if (Number.isFinite(c) && Math.abs(c) > 1e3 && Math.abs(c) > 5 * Math.abs(b))
      return { value: Math.sign(c) * Infinity, off: 0, by };
    const last = c - b;
    if (!(Math.abs(last) < 1e-2 * Math.max(1, Math.abs(c)))) return { ...NOTHING, by };
    // Each place is ten times closer, so what is left shrinks by the same factor each time.
    const shrinks = last / (b - a);
    const rest =
      shrinks > 0 && shrinks < 0.7 && Math.abs(last) > 1e-9 * Math.abs(c)
        ? (last * shrinks) / (1 - shrinks)
        : 0;
    return {
      value: c + rest,
      off: rest === 0 ? Math.abs(last) : 0.05 * Math.abs(rest) + 1e-3 * Math.abs(last),
      by,
    };
  };
  if (!Number.isFinite(at)) return near(1);
  if (side) return near(side);
  const [left, right] = [near(-1), near(1)];
  if (left.value === right.value) return right;
  const apart = Math.abs(left.value - right.value);
  return apart <= 2 * (left.off + right.off) + 1e-6 * Math.max(1, Math.abs(right.value))
    ? right
    : { ...right, value: NaN };
}

/** The numbers between two ends where a function is 0, found by looking for a change of sign or a touch. */
export function rootsBetween(
  f: (x: number) => number,
  from: number,
  to: number,
  samples = 4000,
): number[] {
  const found: number[] = [];
  const add = (x: number) => {
    if (!found.some((one) => Math.abs(one - x) < 1e-6 * Math.max(1, Math.abs(x))))
      found.push(x);
  };
  const width = (to - from) / samples;
  // Off the round numbers, so a hole or a root at 0 falls between two samples.
  const at = (n: number) => from + (n + 0.3819) * width;
  let x0 = at(-1);
  let y0 = f(x0);
  let x1 = at(0);
  let y1 = f(x1);
  for (let n = 1; n <= samples; n++) {
    const x2 = at(n);
    const y2 = f(x2);
    if (y1 === 0) add(x1);
    else if (y1 * y2 < 0) {
      const root = halve(f, x1, x2);
      if (root !== null) add(root);
    } else if (
      Math.abs(y1) <= Math.abs(y0) &&
      Math.abs(y1) <= Math.abs(y2) &&
      y0 * y2 > 0
    ) {
      // It turns around here: it may just touch 0.
      const low = lowest((x) => Math.abs(f(x)), x0, x2);
      const scale = Math.max(Math.abs(y0), Math.abs(y2), 1e-12);
      if (Math.abs(f(low)) < 1e-9 * Math.max(1, scale)) add(low);
    } else if (Number.isNaN(y1) !== Number.isNaN(y2)) {
      // The edge of where it exists, such as √x at 0.
      const edge = edgeOf(f, x1, x2);
      if (Math.abs(f(edge)) < 1e-5) add(edge);
    }
    [x0, y0, x1, y1] = [x1, y1, x2, y2];
  }
  return found.sort((a, b) => a - b);
}

function halve(f: (x: number) => number, from: number, to: number): number | null {
  let low = from;
  let high = to;
  const sign = Math.sign(f(low));
  for (let n = 0; n < 80; n++) {
    const middle = (low + high) / 2;
    const y = f(middle);
    if (y === 0) return middle;
    if (Number.isNaN(y)) return null;
    if (Math.sign(y) === sign) low = middle;
    else high = middle;
  }
  // A jump, as 1/x at 0, changes sign too.
  const size = Math.max(Math.abs(f(from)), Math.abs(f(to)));
  return Math.abs(f(low)) <= 1e-6 * Math.max(1, size) ? (low + high) / 2 : null;
}

function lowest(f: (x: number) => number, from: number, to: number): number {
  let [a, b] = [from, to];
  const ratio = (Math.sqrt(5) - 1) / 2;
  for (let n = 0; n < 90; n++) {
    const c = b - ratio * (b - a);
    const d = a + ratio * (b - a);
    if (f(c) < f(d)) b = d;
    else a = c;
  }
  return (a + b) / 2;
}

/** The last value that exists between one that does and one that doesn't. */
function edgeOf(f: (x: number) => number, a: number, b: number): number {
  let [inside, outside] = Number.isNaN(f(a)) ? [b, a] : [a, b];
  for (let n = 0; n < 80; n++) {
    const middle = (inside + outside) / 2;
    if (Number.isNaN(f(middle))) outside = middle;
    else inside = middle;
  }
  return inside;
}
