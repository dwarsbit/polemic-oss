// What a formula comes to, and how far off that can be. Two numbers are only called the same
// when they are the same exactly, or no further apart than the rounding on the way there.

import {
  areaFound,
  compile,
  gamma,
  limitFound,
  power,
  rootOf,
  slope,
  totalOf,
  type Values,
} from "./evaluate.js";
import {
  exact,
  exactOf,
  isShort,
  plus as plusExact,
  times as timesExact,
  toNumber,
  type Exact,
} from "./exact.js";
import {
  CONSTANTS,
  head,
  isBranch,
  names,
  parts,
  someTree,
  type Tree,
} from "./tree.js";

export interface Near {
  /** NaN when it has no value, or nobody can tell what it is. */
  value: number;
  /** The most it can be off. Infinity when nobody can tell. */
  off: number;
  /** For whole numbers and fractions, where nothing is rounded. */
  exact: Exact | null;
}

const EPS = 2 ** -52;
/** Too large to hold, too far off, or something this can't work out. */
const LOST: Near = { value: NaN, off: Infinity, exact: null };
/** 1/0 and ln(−1). */
const NONE: Near = { value: NaN, off: 0, exact: null };

export const isLost = (one: Near): boolean => one.off === Infinity;
const isEndless = (one: Near): boolean =>
  !Number.isNaN(one.value) && !isFinite(one.value);

function fromExact(own: Exact): Near {
  const value = toNumber(own);
  // The number itself may be too large to hold while the fraction isn't.
  if (!isFinite(value) || (value === 0 && own[0] !== 0n))
    return { value, off: Infinity, exact: own };
  const whole = own[1] === 1n && Number.isSafeInteger(value);
  return { value, off: whole ? 0 : EPS * Math.abs(value), exact: own };
}

/** A number as it was written, or one found by numbers that can be off a little. */
export function near(value: number, off?: number): Near {
  if (off !== undefined) return { value, off, exact: null };
  const own = exactOf(value);
  if (own) return fromExact(own);
  return isFinite(value) ? { value, off: EPS * Math.abs(value), exact: null } : LOST;
}

/** Keeps a result only when it still says something. */
function kept(value: number, off: number): Near {
  if (Number.isNaN(value)) return NONE;
  if (!isFinite(value) || !isFinite(off)) return LOST;
  // Two large numbers that nearly cancel, or a place right next to where it has no value.
  if (off > 1e-3 * Math.abs(value) && off > 1e-6) return LOST;
  return { value, off, exact: null };
}

/** What a result is when one of its parts has none: null when they all have one. */
function missing(all: Near[]): Near | null {
  if (all.some((one) => Number.isNaN(one.value) && !isLost(one))) return NONE;
  return all.some((one) => isLost(one) || isEndless(one)) ? LOST : null;
}

const short = (own: Exact): Near | null => (isShort(own) ? fromExact(own) : null);

export function plus(a: Near, b: Near): Near {
  const own = a.exact && b.exact && short(plusExact(a.exact, b.exact));
  if (own) return own;
  const none = missing([a, b]);
  if (none) return none;
  const value = a.value + b.value;
  // Not `kept` yet: what is added next may make it large again.
  return isFinite(value)
    ? { value, off: a.off + b.off + EPS * Math.abs(value), exact: null }
    : LOST;
}

export function sum(all: Near[]): Near {
  const total = all.reduce(plus);
  return total.exact || isLost(total) ? total : kept(total.value, total.off);
}

const ZERO = near(0);
const ONE = near(1);
const isZero = (one: Near): boolean => one.exact !== null && one.exact[0] === 0n;

export function times(a: Near, b: Near): Near {
  const own = a.exact && b.exact && short(timesExact(a.exact, b.exact));
  if (own) return own;
  const none = missing([a, b]);
  if (none) return none;
  if (isZero(a) || isZero(b)) return ZERO;
  const value = a.value * b.value;
  // Too small to hold isn't 0.
  if (value === 0 && a.value !== 0 && b.value !== 0) return LOST;
  return kept(
    value,
    a.off * Math.abs(b.value) +
      b.off * Math.abs(a.value) +
      a.off * b.off +
      EPS * Math.abs(value),
  );
}

export function over(a: Near, b: Near): Near {
  if (b.value === 0 && b.off === 0) return NONE;
  if (b.exact) return times(a, fromExact(exact(b.exact[1], b.exact[0])));
  const none = missing([a, b]);
  if (none) return none;
  // It may be 0.
  if (Math.abs(b.value) <= 2 * b.off) return LOST;
  if (isZero(a)) return ZERO;
  const value = a.value / b.value;
  if (value === 0 && a.value !== 0) return LOST;
  return kept(
    value,
    (a.off + Math.abs(value) * b.off) / (Math.abs(b.value) - b.off) +
      EPS * Math.abs(value),
  );
}

export const negate = (a: Near): Near => ({
  value: -a.value,
  off: a.off,
  exact: a.exact && [-a.exact[0], a.exact[1]],
});

/** What a series or a long product adds to the rounding, against one step. */
const SERIES = 200;

/** A function of numbers, tried with each of them a little lower and higher. */
function through(f: (...all: number[]) => number, all: Near[], digits = 4): Near {
  const none = missing(all);
  if (none) return none;
  const values = all.map((one) => one.value);
  const around = all.flatMap(({ off }, n) =>
    off === 0
      ? []
      : [-2, 2].map((by) =>
          f(...values.map((one, m) => (m === n ? one + by * off : one))),
        ),
  );
  let value = f(...values);
  // √0 when rounding left −1e-17 in it.
  if (Number.isNaN(value)) value = around.find((one) => !Number.isNaN(one)) ?? NaN;
  if (Number.isNaN(value)) return NONE;
  let off = digits * EPS * Math.abs(value);
  for (const one of around) if (!Number.isNaN(one)) off += Math.abs(one - value);
  return kept(value, off);
}

function toThe(a: Near, b: Near, root: number | null): Near {
  const exponent = b.exact;
  if (a.exact && exponent && exponent[1] === 1n) {
    const [by, size] = [exponent[0], exponent[0] < 0n ? -exponent[0] : exponent[0]];
    if (isZero(a)) return by > 0n ? ZERO : NONE;
    const digits = Math.max(...a.exact.map((one) => one.toString(16).length));
    const isOne = a.exact[1] === 1n && (a.exact[0] === 1n || a.exact[0] === -1n);
    if (isOne) return size % 2n ? a : ONE;
    if (size <= 100_000n && digits * Number(size) <= 1200) {
      const [p, q] = [a.exact[0] ** size, a.exact[1] ** size];
      return fromExact(by < 0n ? exact(q, p) : exact(p, q));
    }
  }
  const result = through((x, y) => power(x, y, root), [a, b]);
  return result.value === 0 && a.value !== 0 ? LOST : result;
}

/** A place where a sum, an area or a limit ends, which can be at infinity. */
const endOf = (tree: Tree, values: Places): Near =>
  typeof tree === "string" && tree in CONSTANTS && !isFinite(CONSTANTS[tree])
    ? { value: CONSTANTS[tree], off: 0, exact: null }
    : measure(tree, values);

export type Places = Record<string, Near>;

const plain = (values: Places): Values =>
  Object.fromEntries(Object.entries(values).map(([name, one]) => [name, one.value]));

export function measure(tree: Tree, values: Places = {}): Near {
  if (typeof tree === "number") return near(tree);
  if (typeof tree === "string") {
    if (tree in CONSTANTS) {
      const value = CONSTANTS[tree];
      return { value, off: isFinite(value) ? EPS * value : 0, exact: null };
    }
    return values[tree] ?? LOST;
  }
  const kind = tree[0];
  const all = parts(tree);
  switch (kind) {
    case "D":
      return slopeNear(all, values);
    case "Integrate":
      return areaNear(all, values);
    case "Sum":
    case "Product":
      return sumNear(tree, values);
    case "Limit":
      return limitOfTree(all, values);
  }
  const of = all.map((part) => measure(part, values));
  switch (kind) {
    case "Add":
      return sum(of);
    case "Multiply":
      return of.reduce(times);
    case "Negate":
      return negate(of[0]);
    case "Divide":
      return over(of[0], of[1]);
    case "Power":
      // Written as a power, x⁰ is 1 wherever the exponent is the number 0.
      if (all[1] === 0) return Number.isNaN(of[0].value) ? of[0] : ONE;
      return toThe(of[0], of[1], rootOf(all[1]));
    case "Root": {
      const degree = of[1].value;
      return toThe(of[0], over(ONE, of[1]), Number.isInteger(degree) ? degree : null);
    }
    case "Factorial": {
      const [n] = of;
      if (n.exact && n.exact[1] === 1n && n.exact[0] >= 0n && n.exact[0] <= 400n) {
        let product = 1n;
        for (let k = 2n; k <= n.exact[0]; k++) product *= k;
        return fromExact([product, 1n]);
      }
      return through((x) => gamma(x + 1), of, SERIES);
    }
    case "Abs":
      return of[0].value < 0 || (of[0].exact && of[0].exact[0] < 0n)
        ? negate(of[0])
        : of[0];
    case "Floor":
    case "Ceil":
      if (of[0].exact) {
        const [above, below] = of[0].exact;
        const up = kind === "Ceil" ? -1n : 1n;
        const [p, q] = [up * above, below];
        const low = p / q - (p % q < 0n ? 1n : 0n);
        return fromExact([up * low, 1n]);
      }
  }
  // The rest is worked out as it is for a plot.
  if (!KNOWN.has(kind)) return LOST;
  const run = compile([kind, ...all.map((_, n) => `p${n}`)]);
  return through(
    (...numbers) => run(Object.fromEntries(numbers.map((one, n) => [`p${n}`, one]))),
    of,
    /^(?:Gamma|Erf|Binomial)$/.test(kind) ? SERIES : undefined,
  );
}

const KNOWN = new Set(
  (
    "Sin Cos Tan Cot Sec Csc Arcsin Arccos Arctan Sinh Cosh Tanh Arsinh Arcosh Artanh " +
    "Ln Sqrt Floor Ceil Gamma Erf Log Binomial GCD LCM Mod"
  ).split(" "),
);

function slopeNear([body, by, ...more]: Tree[], values: Places): Near {
  if (typeof by !== "string" || more.length > 0) return LOST;
  const at = values[by];
  if (!at) return LOST;
  const none = missing([at]);
  if (none) return none;
  const own = measure(body, values);
  if (isLost(own) || Number.isNaN(own.value)) return own;
  const f = compile(body);
  const [value, other] = [1, 0.5].map((wide) => slope(f, by, plain(values), wide));
  if (Number.isNaN(value) || Number.isNaN(other)) return NONE;
  const rounding = (own.off + EPS * Math.abs(own.value)) * 1e4;
  return kept(value, 10 * Math.abs(value - other) + rounding + 1e-12 * Math.abs(value));
}

/** Off the round numbers, so that a hole falls between two of them. */
const LOOKS = 60;

function areaNear([body, range]: Tree[], values: Places): Near {
  if (!isBranch(range)) return LOST;
  const [name, ...ends] = parts(range);
  const [from, to] = ends.map((one) => endOf(one, values));
  for (const end of [from, to])
    if (!end || Number.isNaN(end.value)) return end && !isLost(end) ? NONE : LOST;
  const numbers = plain(values);
  const run = compile(body);
  const f = (x: number) => run({ ...numbers, [name as string]: x });
  const low = isFinite(from.value) ? from.value : Math.min(-20, to.value - 20);
  const high = isFinite(to.value) ? to.value : Math.max(20, low + 20);
  for (let n = 0; n < LOOKS; n++)
    // Where it has no value, or is too large to hold, there is no area either.
    if (!isFinite(f(low + ((n + 0.3819) * (high - low)) / LOOKS))) return LOST;
  const own = areaFound(f, from.value, to.value);
  // Of 1/x around 0 the halves cancel, and yet it has no area.
  const size = areaFound((x) => Math.abs(f(x)), from.value, to.value);
  if (!(size.off <= 1e-3 * Math.abs(size.value))) return LOST;
  return kept(own.value, 4 * own.off + 1e-10 * Math.abs(size.value));
}

function sumNear(tree: Tree, values: Places): Near {
  const [body, range] = parts(tree);
  if (!isBranch(range)) return LOST;
  const [name, ...ends] = parts(range);
  const [from, to] = ends.map((one) => endOf(one, values));
  for (const end of [from, to]) {
    if (!end || isLost(end)) return LOST;
    if (
      Number.isNaN(end.value) ||
      (isFinite(end.value) && !Number.isInteger(end.value))
    )
      return NONE;
  }
  if (!isFinite(from.value)) return LOST;
  const product = head(tree) === "Product";
  const numbers = plain(values);
  const run = compile(body);
  const f = (n: number) => run({ ...numbers, [name as string]: n });
  const { value, off } = totalOf(f, from.value, to.value, product);
  if (Number.isNaN(value)) return LOST;
  if (isFinite(to.value)) return kept(value, off + 64 * EPS * Math.abs(value));
  if (!isFinite(value)) return { value, off: 0, exact: null };
  // 1 − 1 + 1 − … comes back to the same number and yet goes nowhere.
  const last = Math.abs(f(from.value + 7999) - (product ? 1 : 0));
  const first = Math.max(...[0, 1, 2].map((n) => Math.abs(f(from.value + n)) || 0));
  return last <= 1e-3 * first ? kept(value, off) : LOST;
}

function limitOfTree([body, name, to, side]: Tree[], values: Places): Near {
  if (typeof name !== "string") return LOST;
  const at = endOf(to, values);
  if (Number.isNaN(at.value)) return at;
  const numbers = plain(values);
  const run = compile(body);
  // eˣ is too large to hold long before x is 100,000.
  for (const closest of isFinite(at.value) ? [1e-5] : [1e-5, 1 / 600, 1 / 25]) {
    const { value, off, by } = limitFound(
      (x) => run({ ...numbers, [name]: x }),
      at.value,
      side as number | undefined,
      closest,
    );
    const own = measure(body, { ...values, [name]: near(by, 0) });
    if (Number.isNaN(value) || isLost(own)) continue;
    if (!isFinite(value)) return { value, off: 0, exact: null };
    const whole = off + 4 * own.off;
    if (whole <= 1e-3 * Math.max(1, Math.abs(value)))
      return { value, off: whole, exact: null };
  }
  return LOST;
}

/** Whether two numbers are the same. Null when nobody can tell. */
export function same(a: Near, b: Near): boolean | null {
  if (a.exact && b.exact) return a.exact[0] === b.exact[0] && a.exact[1] === b.exact[1];
  if (isLost(a) || isLost(b) || Number.isNaN(a.value) || Number.isNaN(b.value))
    return null;
  // What grows without end is only the same as something else that does.
  if (isEndless(a) || isEndless(b)) {
    return a.value === b.value;
  }
  return Math.abs(a.value - b.value) <= 2 * (a.off + b.off);
}

/** Whether a formula has a number in it that is too large to work with, such as 9^(9^9). */
export const isTooLarge = (tree: Tree): boolean =>
  someTree(
    tree,
    (at) =>
      (head(at) === "Power" || head(at) === "Factorial") &&
      names(at).length === 0 &&
      isLost(measure(at)),
  );
