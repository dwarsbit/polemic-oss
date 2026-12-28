// Fractions of polynomials with exact numbers. Two formulas are shown equal here by working both
// out to the same thing, with sin² + cos² = 1 and √a² = a, and not by comparing numbers.

import { asFraction } from "./ce.js";
import { evaluate } from "./evaluate.js";
import { exact, gcd, plus, times, type Exact } from "./exact.js";
import { head, isBranch, parts, type Branch, type Tree } from "./tree.js";

/** What a polynomial is made of besides numbers: x, sin x, √2, eˣ. */
type Powers = ReadonlyMap<string, number>;
interface Term {
  by: Exact;
  of: Powers;
}
/** Terms by what they are made of. */
export type Poly = Map<string, Term>;
export interface Fraction {
  top: Poly;
  below: Poly;
}

/** Past this many terms nobody reads it, and working on takes long. */
const MOST_TERMS = 400;
class TooMuch extends Error {}

const keyOf = (of: Powers): string =>
  [...of]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([atom, power]) => `${atom}^${power}`)
    .join("*");

const poly = (...terms: Term[]): Poly => {
  const all: Poly = new Map();
  for (const term of terms) put(all, term);
  return all;
};
const number = (value: Exact): Poly => poly({ by: value, of: new Map() });
const ONE = number([1n, 1n]);
const atom = (tree: Tree, power = 1): Poly =>
  poly({ by: [1n, 1n], of: new Map([[JSON.stringify(tree), power]]) });

function put(all: Poly, term: Term) {
  const key = keyOf(term.of);
  const old = all.get(key);
  const by = old ? plus(old.by, term.by) : term.by;
  if (by[0] === 0n) all.delete(key);
  else all.set(key, { by, of: term.of });
  if (all.size > MOST_TERMS) throw new TooMuch();
}

export function add(a: Poly, b: Poly): Poly {
  const all = new Map(a);
  for (const term of b.values()) put(all, term);
  return all;
}

export function multiply(a: Poly, b: Poly): Poly {
  const all: Poly = new Map();
  for (const one of a.values())
    for (const two of b.values()) {
      const of = new Map(one.of);
      for (const [name, power] of two.of) {
        const whole = (of.get(name) ?? 0) + power;
        if (whole) of.set(name, whole);
        else of.delete(name);
      }
      put(all, { by: times(one.by, two.by), of });
    }
  return all;
}

const scale = (a: Poly, by: Exact): Poly => multiply(a, number(by));
export const same = (a: Poly, b: Poly): boolean =>
  add(a, scale(b, [-1n, 1n])).size === 0;
const isOne = (a: Poly): boolean => same(a, ONE);

function power(a: Poly, times: number): Poly {
  if (times > 12) throw new TooMuch();
  let result = ONE;
  for (let n = 0; n < times; n++) result = multiply(result, a);
  return result;
}

/** sin²u becomes 1 − cos²u, and √w² becomes w, until neither is left. */
export function reduce(a: Poly): Poly {
  let now = a;
  for (let round = 0; round < 40; round++) {
    let changed = false;
    let next: Poly = new Map();
    for (const { by, of } of now.values()) {
      let piece = number(by);
      for (const [name, times] of of) {
        const tree = JSON.parse(name) as Tree;
        const kind = head(tree);
        if (kind === "Sin" && times >= 2) {
          const cos = atom(["Cos", parts(tree)[0]], 2);
          piece = multiply(piece, power(add(ONE, scale(cos, [-1n, 1n])), times >> 1));
          if (times % 2) piece = multiply(piece, atom(tree));
          changed = true;
        } else if (kind === "Root" && times >= (parts(tree)[1] as number)) {
          const degree = parts(tree)[1] as number;
          const inside = fractionOf(parts(tree)[0], NO_ANGLES);
          if (inside && isOne(inside.below)) {
            piece = multiply(piece, power(inside.top, Math.floor(times / degree)));
            if (times % degree) piece = multiply(piece, atom(tree, times % degree));
            changed = true;
            continue;
          }
          piece = multiply(piece, atom(tree, times));
        } else piece = multiply(piece, atom(tree, times));
      }
      next = add(next, piece);
    }
    now = next;
    if (!changed) return now;
  }
  return now;
}

/** The smallest piece of each angle, so that sin 3x and cos x are both about x. */
export type Angles = Map<string, Exact>;
const NO_ANGLES: Angles = new Map();

export function anglesIn(...trees: Tree[]): Angles {
  const angles: Angles = new Map();
  const visit = (tree: Tree) => {
    if (!isBranch(tree)) return;
    if (/^(?:Sin|Cos|Tan|Cot|Sec|Csc)$/.test(tree[0])) {
      const inside = quietly(() => fractionOf(tree[1], NO_ANGLES));
      if (inside && isOne(inside.below))
        for (const [key, { by }] of inside.top) {
          if (key === "" || key === `"Pi"^1`) continue;
          const old = angles.get(key);
          angles.set(
            key,
            old
              ? exact(gcd(old[0] * by[1], by[0] * old[1]), old[1] * by[1])
              : exact(by[0] < 0n ? -by[0] : by[0], by[1]),
          );
        }
    }
    parts(tree).forEach(visit);
  };
  trees.forEach(visit);
  return angles;
}

export function quietly<T>(run: () => T): T | null {
  try {
    return run();
  } catch {
    return null;
  }
}

const whole = (top: Poly): Fraction => ({ top, below: ONE });

/** A formula as one fraction, or null when it holds something else, such as an integral. */
export function fractionOf(tree: Tree, angles: Angles): Fraction | null {
  if (typeof tree === "number") {
    if (Number.isInteger(tree)) return whole(number([BigInt(tree), 1n]));
    const parted = asFraction(tree);
    return parted && whole(number([BigInt(parted[1]), BigInt(parted[2])]));
  }
  if (typeof tree === "string")
    return /Infinity|Imaginary/.test(tree) ? null : whole(atom(tree));
  const [a, b] = parts(tree);
  const all = () => parts(tree).map((one) => fractionOf(one, angles));
  switch (tree[0]) {
    case "Add":
      return all().reduce<Fraction | null>(
        (x, y) => x && y && sum(x, y),
        whole(new Map()),
      );
    case "Multiply":
      return all().reduce<Fraction | null>(
        (x, y) => x && y && product(x, y),
        whole(ONE),
      );
    case "Negate":
      return fractionOf(["Multiply", -1, a], angles);
    case "Divide": {
      const [x, y] = all();
      return x && y && y.top.size > 0 ? product(x, upsideDown(y)) : null;
    }
    case "Sqrt":
      return radical(a, 1, 2, angles);
    case "Root":
      return typeof b === "number" ? radical(a, 1, b, angles) : null;
    case "Power":
      return powerOf(a, b, angles);
    case "Sin":
    case "Cos":
      return trig(a, angles)?.[tree[0] === "Sin" ? 0 : 1] ?? null;
    case "Tan":
      return fractionOf(["Divide", ["Sin", a], ["Cos", a]], angles);
    case "Cot":
      return fractionOf(["Divide", ["Cos", a], ["Sin", a]], angles);
    case "Sec":
      return fractionOf(["Divide", 1, ["Cos", a]], angles);
    case "Csc":
      return fractionOf(["Divide", 1, ["Sin", a]], angles);
    case "Sinh":
    case "Cosh": {
      const up: Tree = ["Power", "ExponentialE", a];
      const down: Tree = ["Power", "ExponentialE", ["Negate", a]];
      return fractionOf(
        ["Divide", ["Add", up, tree[0] === "Sinh" ? ["Negate", down] : down], 2],
        angles,
      );
    }
    case "Tanh":
      return fractionOf(["Divide", ["Sinh", a], ["Cosh", a]], angles);
    case "Ln":
      return logarithm(a, angles);
    case "Log":
      return fractionOf(["Divide", ["Ln", a], ["Ln", b]], angles);
    // As they are, with what is inside written one way.
    case "Abs":
    case "Arcsin":
    case "Arccos":
    case "Arctan": {
      const inside = all();
      if (inside.some((one) => !one)) return null;
      return whole(
        atom([tree[0], ...inside.map((one) => fractionTree(tidied(one!)))] as Branch),
      );
    }
    default:
      return null;
  }
}

/**
 * The logarithm of a product as a sum: ln(x²y) is 2 ln|x| + ln|y| wherever it has a value. Two
 * sides with the same sum are equal wherever both exist.
 */
function logarithm(tree: Tree, angles: Angles): Fraction | null {
  const inside = fractionOf(head(tree) === "Abs" ? parts(tree)[0] : tree, angles);
  if (!inside || inside.top.size === 0) return null;
  let total: Poly = new Map();
  const put = (one: Tree, times: bigint) => {
    total = add(total, scale(atom(["Ln", one]), [times, 1n]));
  };
  const { top, below } = tidied(inside);
  for (const [side, sign] of [
    [top, 1n],
    [below, -1n],
  ] as const) {
    if (side.size > 1) {
      put(["Abs", polyTree(side)], sign);
      continue;
    }
    const [{ by, of }] = side.values();
    for (const [name, times] of of) {
      const own = JSON.parse(name) as Tree;
      if (head(own) === "Power" && parts(own)[0] === "ExponentialE") {
        const exponent = fractionOf(parts(own)[1], angles);
        if (!exponent || !isOne(exponent.below)) return null;
        total = add(total, scale(exponent.top, [sign * BigInt(times), 1n]));
      } else if (own === "ExponentialE")
        total = add(total, number([sign * BigInt(times), 1n]));
      else if (head(own) === "Root")
        total = add(
          total,
          scale(atom(["Ln", ["Abs", parts(own)[0]]]), [
            sign * BigInt(times),
            BigInt(parts(own)[1] as number),
          ]),
        );
      else put(["Abs", own], sign * BigInt(times));
    }
    for (const [size, way] of [
      [by[0] < 0n ? -by[0] : by[0], sign],
      [by[1], -sign],
    ])
      for (const [prime, times] of primes(size)) put(prime, way * BigInt(times));
  }
  return whole(total);
}

function primes(size: bigint): [number, number][] {
  const all: [number, number][] = [];
  let left = size;
  for (let f = 2n; f * f <= left && f < 10_000n; f++) {
    let times = 0;
    while (left % f === 0n) {
      left /= f;
      times++;
    }
    if (times) all.push([Number(f), times]);
  }
  if (left > 1n) all.push([Number(left), 1]);
  return all;
}

const sum = (x: Fraction, y: Fraction): Fraction =>
  same(x.below, y.below)
    ? { top: add(x.top, y.top), below: x.below }
    : {
        top: add(multiply(x.top, y.below), multiply(y.top, x.below)),
        below: multiply(x.below, y.below),
      };
const product = (x: Fraction, y: Fraction): Fraction => ({
  top: multiply(x.top, y.top),
  below: multiply(x.below, y.below),
});
const upsideDown = ({ top, below }: Fraction): Fraction => ({ top: below, below: top });

function powerOf(base: Tree, exponent: Tree, angles: Angles): Fraction | null {
  if (typeof exponent === "number" && Number.isInteger(exponent)) {
    const own = fractionOf(base, angles);
    if (!own || (exponent < 0 && own.top.size === 0)) return null;
    const up = exponent < 0 ? upsideDown(own) : own;
    const size = Math.abs(exponent);
    return { top: power(up.top, size), below: power(up.below, size) };
  }
  if (head(exponent) === "Negate") {
    const own = powerOf(base, parts(exponent)[0], angles);
    return own && upsideDown(own);
  }
  const [above, below] = head(exponent) === "Divide" ? parts(exponent) : [];
  if (typeof above === "number" && typeof below === "number")
    return radical(base, above, below, angles);
  // e^{2x + 1} is (eˣ)² times e. The letters stay in the exponent, the numbers come out.
  const inside = fractionOf(exponent, NO_ANGLES);
  if (!inside || !isOne(inside.below)) return null;
  let result = whole(ONE);
  for (const { by, of } of inside.top.values()) {
    if (by[1] !== 1n || by[0] > 12n || by[0] < -12n) return null;
    const unit = termTree({ by: [1n, 1n], of });
    const size = Number(by[0]);
    const one =
      of.size === 0
        ? powerOf(base, size, angles)
        : whole(atom(["Power", base, unit], Math.abs(size)));
    if (!one) return null;
    result = product(result, size < 0 && of.size > 0 ? upsideDown(one) : one);
  }
  return result;
}

function radical(
  base: Tree,
  above: number,
  degree: number,
  angles: Angles,
): Fraction | null {
  if (!Number.isInteger(above) || !Number.isInteger(degree) || degree < 2) return null;
  const inside = fractionOf(base, angles);
  if (!inside) return null;
  const { top, below } = tidied(inside);
  if (!isOne(below)) return null;
  // √8 is 2√2.
  if (degree === 2 && top.size === 1 && top.has("")) {
    const [n, d] = top.get("")!.by;
    if (d === 1n && n > 0n && n < 1_000_000n) {
      let outside = 1n;
      let left = n;
      for (let f = 2n; f * f <= left; f++)
        while (left % (f * f) === 0n) {
          left /= f * f;
          outside *= f;
        }
      const own = multiply(
        number([outside, 1n]),
        left === 1n ? ONE : atom(["Root", Number(left), 2]),
      );
      const up = power(own, Math.abs(above));
      return above < 0 ? { top: ONE, below: up } : whole(up);
    }
  }
  const own = whole(atom(["Root", polyTree(top), degree], Math.abs(above)));
  return above < 0 ? upsideDown(own) : own;
}

const HALF: Tree = ["Divide", 1, 2];
/** sin of n times π/12, where it is a number people know. */
const SINES: Record<number, Tree> = {
  0: 0,
  2: HALF,
  3: ["Divide", ["Sqrt", 2], 2],
  4: ["Divide", ["Sqrt", 3], 2],
  6: 1,
};
function sineOf(n: number): Tree | null {
  const at = ((n % 24) + 24) % 24;
  if (at > 12) {
    const one = sineOf(at - 12);
    return one === null ? null : ["Negate", one];
  }
  return SINES[at > 6 ? 12 - at : at] ?? null;
}

/** The sine and cosine of an angle, in those of its smallest pieces. */
function trig(angle: Tree, angles: Angles): [Fraction, Fraction] | null {
  const inside = fractionOf(angle, NO_ANGLES);
  if (!inside) return null;
  const { top, below } = tidied(inside);
  let now: [Poly, Poly] = [new Map(), ONE];
  const turn = ([s, c]: [Poly, Poly], negative = false) => {
    const sin = negative ? scale(s, [-1n, 1n]) : s;
    now = [
      add(multiply(now[0], c), multiply(now[1], sin)),
      add(multiply(now[1], c), scale(multiply(now[0], sin), [-1n, 1n])),
    ];
  };
  if (!isOne(below)) {
    const own = fractionTree({ top, below });
    return [whole(atom(["Sin", own])), whole(atom(["Cos", own]))];
  }
  for (const [key, { by, of }] of top) {
    if (key === `"Pi"^1`) {
      const twelfths = (12n * by[0]) / by[1];
      if ((12n * by[0]) % by[1] === 0n) {
        const [s, c] = [sineOf(Number(twelfths)), sineOf(Number(twelfths) + 6)];
        const known = [s, c].map((one) =>
          one === null ? null : fractionOf(one, NO_ANGLES),
        );
        if (known.every((one) => one !== null)) {
          // They are over 2 at most: a number again.
          turn(known.map((one) => overNumber(one)) as [Poly, Poly]);
          continue;
        }
      }
    }
    const unit = angles.get(key) ?? exact(by[0] < 0n ? -by[0] : by[0], by[1]);
    const size = times(by, exact(unit[1], unit[0]));
    if (size[1] !== 1n || size[0] > 8n || size[0] < -8n) return null;
    const piece = termTree({ by: unit, of });
    const own: [Poly, Poly] = [atom(["Sin", piece]), atom(["Cos", piece])];
    for (let n = 0; n < Math.abs(Number(size[0])); n++) turn(own, size[0] < 0n);
  }
  return [whole(now[0]), whole(now[1])];
}

/** A fraction over a plain number as a polynomial. */
function overNumber({ top, below }: Fraction): Poly {
  const [n, d] = below.get("")!.by;
  return scale(top, exact(d, n));
}

/** Whether both are the same, worked out exactly. Null when they hold something else. */
export function provenEqual(left: Tree, right: Tree): boolean | null {
  return quietly(() => {
    const angles = anglesIn(left, right);
    const [a, b] = [fractionOf(left, angles), fractionOf(right, angles)];
    if (!a || !b) return null;
    return same(reduce(multiply(a.top, b.below)), reduce(multiply(b.top, a.below)))
      ? true
      : null;
  });
}

/** Shared numbers and letters cancelled, and no fractions left inside. */
export function tidied({ top, below }: Fraction): Fraction {
  if (top.size === 0) return whole(top);
  const all = [...top.values(), ...below.values()];
  const shared = new Map(all[0].of);
  for (const { of } of all)
    for (const [name, times] of shared) {
      const least = Math.min(times, of.get(name) ?? 0);
      if (least > 0) shared.set(name, least);
      else shared.delete(name);
    }
  const cancel = (one: Poly): Poly =>
    poly(
      ...[...one.values()].map(({ by, of }) => {
        const left = new Map(of);
        for (const [name, times] of shared) {
          const rest = left.get(name)! - times;
          if (rest) left.set(name, rest);
          else left.delete(name);
        }
        return { by, of: left };
      }),
    );
  const content = (one: Poly): Exact =>
    [...one.values()].reduce<Exact>(
      (x, { by }) => exact(gcd(x[0] * by[1], by[0] * x[1]), x[1] * by[1]),
      [0n, 1n],
    );
  const [n, d] = [content(top), content(below)];
  const lead = [...below.values()][0].by[0] < 0n ? -1n : 1n;
  const by = times(n, exact(d[1], d[0]));
  return {
    top: scale(cancel(top), times(exact(n[1] * lead, n[0]), [by[0], 1n])),
    below: scale(cancel(below), times(exact(d[1] * lead, d[0]), [by[1], 1n])),
  };
}

function numberTree([above, below]: Exact): Tree {
  return below === 1n ? Number(above) : ["Divide", Number(above), Number(below)];
}

function atomTree(name: string, times: number): Tree {
  let tree = JSON.parse(name) as Tree;
  if (head(tree) === "Root" && parts(tree)[1] === 2) tree = ["Sqrt", parts(tree)[0]];
  if (times === 1) return tree;
  if (head(tree) === "Power")
    return ["Power", parts(tree)[0], ["Multiply", times, parts(tree)[1]]];
  return ["Power", tree, times];
}

function termTree({ by, of }: Term): Tree {
  const factors = [...of].map(([name, times]) => atomTree(name, times));
  const size: Exact = by[0] < 0n ? [-by[0], by[1]] : by;
  const [above, below] = [Number(size[0]), Number(size[1])];
  const top = above === 1 && factors.length ? factors : [above, ...factors];
  const line: Tree = top.length === 1 ? top[0] : ["Multiply", ...top];
  const all: Tree = below === 1 ? line : ["Divide", line, below];
  return by[0] < 0n ? (typeof all === "number" ? -all : ["Negate", all]) : all;
}

export function polyTree(one: Poly): Tree {
  const terms = [...one.values()];
  if (terms.length === 0) return 0;
  const degree = ({ of }: Term) => [...of.values()].reduce((x, y) => x + y, 0);
  terms.sort((a, b) => degree(b) - degree(a));
  // 1 − cos²x, not −cos²x + 1.
  const first = terms.findIndex(({ by }) => by[0] > 0n);
  if (first > 0) terms.unshift(...terms.splice(first, 1));
  const trees = terms.map(termTree);
  return trees.length === 1 ? trees[0] : ["Add", ...trees];
}

export function fractionTree({ top, below }: Fraction): Tree {
  if (below.size === 1 && below.has("")) {
    const { by } = below.get("")!;
    return polyTree(scale(top, exact(by[1], by[0])));
  }
  return ["Divide", polyTree(top), polyTree(below)];
}

/**
 * An equation with one letter, to the first power, as people solve it: the brackets away, then the
 * letter on one side and the numbers on the other. Null when it isn't such an equation.
 */
export function linearSteps(left: Tree, right: Tree, name: string): Tree[] | null {
  return quietly(() => {
    const letter = keyOf(new Map([[JSON.stringify(name), 1]]));
    const sides = [left, right].map((side) => {
      const found = fractionOf(side, anglesIn(left, right));
      const below = found?.below.get("");
      if (!found || !below || found.below.size > 1) return null;
      return scale(found.top, exact(below.by[1], below.by[0]));
    });
    const [a, b] = sides;
    if (!a || !b) return null;
    const all = add(a, scale(b, [-1n, 1n]));
    const by = all.get(letter)?.by;
    if (!by || [...all.keys()].some((key) => key !== letter && key !== "")) return null;
    // The letter goes where there are most of it, so that no minus sign is left.
    const sign: Exact = by[0] < 0n ? [-1n, 1n] : [1n, 1n];
    const only = (key: string, times: Exact): Poly => {
      const term = all.get(key);
      return scale(term ? poly(term) : new Map(), times);
    };
    return [
      ["Equal", polyTree(a), polyTree(b)],
      ["Equal", polyTree(only(letter, sign)), polyTree(only("", [-sign[0], 1n]))],
    ];
  });
}

export const numberOf = (one: Exact): Tree => numberTree(one);

/** For tests: whether a fraction still is what it was made from. */
export const valueOf = (one: Fraction, values: Record<string, number>): number =>
  evaluate(fractionTree(one), values);
