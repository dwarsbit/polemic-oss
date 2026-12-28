// Writes a tree as LaTeX, the way a textbook does: 3x² sin x, fractions for divisions and
// negative powers, the highest power first.

import {
  hasHead,
  head,
  isBranch,
  parts,
  piecesOf,
  rowsOf,
  sameTree,
  someTree,
  type Tree,
} from "./tree.js";

const FUNCTION_TEX: Record<string, string> = {
  Sin: "\\sin",
  Cos: "\\cos",
  Tan: "\\tan",
  Cot: "\\cot",
  Sec: "\\sec",
  Csc: "\\csc",
  Arcsin: "\\arcsin",
  Arccos: "\\arccos",
  Arctan: "\\arctan",
  Sinh: "\\sinh",
  Cosh: "\\cosh",
  Tanh: "\\tanh",
  Arsinh: "\\operatorname{arsinh}",
  Arcosh: "\\operatorname{arcosh}",
  Artanh: "\\operatorname{artanh}",
  Ln: "\\ln",
  Erf: "\\operatorname{erf}",
  Gamma: "\\Gamma",
  SinIntegral: "\\operatorname{Si}",
  CosIntegral: "\\operatorname{Ci}",
  ExpIntegral: "\\operatorname{Ei}",
  Determinant: "\\det",
  GCD: "\\gcd",
  LCM: "\\operatorname{lcm}",
};

const NAME_TEX: Record<string, string> = {
  Pi: "\\pi",
  ExponentialE: "e",
  ImaginaryUnit: "i",
  PositiveInfinity: "\\infty",
  NegativeInfinity: "-\\infty",
};

const GREEK = new Set(
  "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi rho varrho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Sigma Upsilon Phi Psi Omega".split(
    " ",
  ),
);

export const RELATION_TEX: Record<string, string> = {
  Equal: "=",
  NotEqual: "\\neq",
  Less: "<",
  LessEqual: "\\leq",
  Greater: ">",
  GreaterEqual: "\\geq",
};

/** How tightly a formula holds together: what is looser than its place gets brackets. */
const LOOSE = { relation: 0, sum: 1, product: 2, negative: 1, power: 3, atom: 4 };

interface Written {
  tex: string;
  hold: number;
}

export const writeTex = (tree: Tree): string => write(tree).tex;

export function writeName(name: string): string {
  if (name in NAME_TEX) return NAME_TEX[name];
  const [base, ...below] = name.split("_");
  const letters = GREEK.has(base)
    ? `\\${base}`
    : base.length > 1
      ? `\\mathrm{${base}}`
      : base;
  return below.length ? `${letters}_{${below.join("_")}}` : letters;
}

/** A number: whole, or a decimal with at most twelve digits; 1.2 × 10^9 when very large or small. */
export function writeNumber(value: number): string {
  if (!Number.isFinite(value)) return value < 0 ? "-\\infty" : "\\infty";
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  const text = String(Number(value.toPrecision(12)));
  const [digits, power] = text.split("e");
  return power ? `${digits}\\cdot 10^{${Number(power)}}` : text;
}

const bracket = (tex: string) => `\\left(${tex}\\right)`;

function at(tree: Tree, least: number): string {
  const { tex, hold } = write(tree);
  return hold < least ? bracket(tex) : tex;
}

function write(tree: Tree): Written {
  if (typeof tree === "number") {
    const tex = writeNumber(tree);
    return {
      tex,
      hold:
        tree < 0 ? LOOSE.negative : tex.includes("cdot") ? LOOSE.product : LOOSE.atom,
    };
  }
  if (typeof tree === "string")
    return {
      tex: writeName(tree),
      hold: tree === "NegativeInfinity" ? LOOSE.negative : LOOSE.atom,
    };
  const [kind, ...rest] = tree;
  const all = rest as Tree[];
  switch (kind) {
    case "Add":
      return { tex: sum(all), hold: LOOSE.sum };
    case "Negate":
      return { tex: `-${at(all[0], LOOSE.product)}`, hold: LOOSE.negative };
    case "Multiply":
    case "Divide":
      return product(tree);
    case "Power":
      return powerOf(all[0], all[1]);
    case "Sqrt":
      return { tex: `\\sqrt{${writeTex(all[0])}}`, hold: LOOSE.atom };
    case "Root":
      return {
        tex: `\\sqrt[${writeTex(all[1])}]{${writeTex(all[0])}}`,
        hold: LOOSE.atom,
      };
    case "Abs":
      return { tex: `\\left|${writeTex(all[0])}\\right|`, hold: LOOSE.atom };
    case "Factorial":
      return { tex: `${at(all[0], LOOSE.atom)}!`, hold: LOOSE.power };
    case "Floor":
      return { tex: `\\lfloor ${writeTex(all[0])}\\rfloor`, hold: LOOSE.atom };
    case "Ceil":
      return { tex: `\\lceil ${writeTex(all[0])}\\rceil`, hold: LOOSE.atom };
    case "Log": {
      const base = all[1] ?? 10;
      return {
        tex: `\\log${base === 10 ? "" : `_{${writeTex(base)}}`}${argument(all[0])}`,
        hold: LOOSE.product,
      };
    }
    case "Binomial":
      return {
        tex: `\\binom{${writeTex(all[0])}}{${writeTex(all[1])}}`,
        hold: LOOSE.atom,
      };
    case "Mod":
      return {
        tex: `${at(all[0], LOOSE.product)}\\bmod ${at(all[1], LOOSE.product)}`,
        hold: LOOSE.sum,
      };
    case "Matrix":
      return {
        tex: `\\begin{pmatrix}${rowsOf(tree)
          .map((row) => row.map(writeTex).join("&"))
          .join("\\\\")}\\end{pmatrix}`,
        hold: LOOSE.atom,
      };
    case "Inverse":
      return { tex: `${at(all[0], LOOSE.atom)}^{-1}`, hold: LOOSE.power };
    case "Transpose":
      return { tex: `${at(all[0], LOOSE.atom)}^{\\top}`, hold: LOOSE.power };
    case "D":
      return {
        tex: `\\frac{\\mathrm{d}}{\\mathrm{d}${writeTex(all[1])}}${bracket(writeTex(all[0]))}`,
        hold: LOOSE.product,
      };
    case "Prime":
      return {
        tex: `${writeTex(all[0])}${"'".repeat(Number(all[1] ?? 1))}`,
        hold: LOOSE.atom,
      };
    case "Call":
      if (all[0] === "\u2032")
        return {
          tex: `${writeTex(all[1])}\\Big|_{${writeTex(all[2])}=${writeTex(all[3])}}`,
          hold: LOOSE.sum,
        };
      return {
        tex: `${writeTex(all[0])}(${all.slice(1).map(writeTex).join(", ")})`,
        hold: LOOSE.atom,
      };
    case "Integrate": {
      const [body, over] = all as [Tree, Tree];
      const [name, from, to] = isBranch(over) ? parts(over) : [over];
      const ends = from === undefined ? "" : `_{${writeTex(from)}}^{${writeTex(to)}}`;
      return {
        tex: `\\int${ends} ${at(body, LOOSE.product)}\\,\\mathrm{d}${writeTex(name)}`,
        hold: LOOSE.product - 0.5,
      };
    }
    case "Sum":
    case "Product": {
      const [name, from, to] = parts(all[1]) as [Tree, Tree, Tree];
      return {
        tex: `\\${kind === "Sum" ? "sum" : "prod"}_{${writeTex(name)}=${writeTex(from)}}^{${writeTex(to)}} ${at(all[0], LOOSE.product)}`,
        hold: LOOSE.product - 0.5,
      };
    }
    case "Limit": {
      const [body, name, to, side] = all as [Tree, Tree, Tree, number];
      const from = side > 0 ? "^{+}" : side < 0 ? "^{-}" : "";
      return {
        tex: `\\lim_{${writeTex(name)}\\to ${writeTex(to)}${from}} ${at(body, LOOSE.product)}`,
        hold: LOOSE.product - 0.5,
      };
    }
    case "List":
      return {
        tex: `\\begin{cases}${all.map(writeTex).join("\\\\")}\\end{cases}`,
        hold: LOOSE.atom,
      };
    case "And":
      return { tex: chain(all), hold: LOOSE.relation };
    case "Or":
      return { tex: all.map(writeTex).join(" \\lor "), hold: LOOSE.relation };
    case "Which":
      return {
        tex: `\\begin{cases}${piecesOf(tree)
          .map(({ where, is }) => writeTex(is) + (where ? `&${writeTex(where)}` : ""))
          .join("\\\\")}\\end{cases}`,
        hold: LOOSE.atom,
      };
    case "Tuple":
    case "Point":
      return { tex: `(${all.map(writeTex).join(", ")})`, hold: LOOSE.atom };
  }
  if (kind in RELATION_TEX)
    return {
      tex: `${writeTex(all[0])}${RELATION_TEX[kind]}${RELATION_TEX[kind].startsWith("\\") ? " " : ""}${writeTex(all[1])}`,
      hold: LOOSE.relation,
    };
  if (kind in FUNCTION_TEX)
    return {
      tex:
        all.length === 1
          ? `${FUNCTION_TEX[kind]}${argument(all[0])}`
          : `${FUNCTION_TEX[kind]}(${all.map(writeTex).join(", ")})`,
      hold: LOOSE.product,
    };
  return {
    tex: `\\operatorname{${kind}}(${all.map(writeTex).join(", ")})`,
    hold: LOOSE.atom,
  };
}

/** 1 < x < 3 where the relations follow on from each other. */
function chain(all: Tree[]): string {
  const linked =
    all.length > 1 &&
    all.every((one, n) => n === 0 || sameTree(parts(all[n - 1])[1], parts(one)[0]));
  if (!linked) return all.map(writeTex).join(" \\land ");
  return all
    .map((one, n) =>
      n === 0 ? writeTex(one) : writeTex(one).slice(writeTex(parts(one)[0]).length),
    )
    .join("");
}

/** sin x and ln 2, but sin(2x). */
function argument(tree: Tree): string {
  const simple =
    (typeof tree === "number" && tree >= 0) ||
    (typeof tree === "string" && tree !== "NegativeInfinity");
  if (simple) return ` ${writeTex(tree)}`;
  if (head(tree) === "Abs") return writeTex(tree);
  return bracket(writeTex(tree));
}

function powerOf(base: Tree, exponent: Tree): Written {
  const [top, below] = head(exponent) === "Divide" ? parts(exponent) : [];
  if (goesUnder(exponent)) return product(["Power", base, exponent]);
  if (top === 1 && typeof below === "number")
    return below === 2
      ? { tex: `\\sqrt{${writeTex(base)}}`, hold: LOOSE.atom }
      : { tex: `\\sqrt[${below}]{${writeTex(base)}}`, hold: LOOSE.atom };
  // sin²x
  const kind = head(base);
  if (
    typeof exponent === "number" &&
    exponent > 0 &&
    kind &&
    /^(?:Sin|Cos|Tan|Cot|Sec|Csc|Sinh|Cosh|Tanh|Ln)$/.test(kind)
  )
    return {
      tex: `${FUNCTION_TEX[kind]}^{${exponent}}${argument(parts(base)[0])}`,
      hold: LOOSE.product,
    };
  return { tex: `${at(base, LOOSE.atom)}^{${writeTex(exponent)}}`, hold: LOOSE.power };
}

/** x^{-2} goes under a line; e^{-x} keeps its minus. */
const goesUnder = (exponent: Tree): boolean =>
  typeof exponent === "number"
    ? exponent < 0
    : head(exponent) === "Divide" &&
      parts(exponent).every((part) => typeof part === "number") &&
      signOf(exponent)[0];

/** Splits a term into its sign and the rest. */
export function signOf(tree: Tree): [negative: boolean, size: Tree] {
  if (typeof tree === "number") return tree < 0 ? [true, -tree] : [false, tree];
  if (tree === "NegativeInfinity") return [true, "PositiveInfinity"];
  const kind = head(tree);
  if (kind === "Negate") {
    const [negative, size] = signOf(parts(tree)[0]);
    return [!negative, size];
  }
  if (kind === "Multiply" || kind === "Divide") {
    let negative = false;
    const rest = parts(tree).map((part) => {
      const inner = head(part);
      if (
        typeof part !== "number" &&
        inner !== "Negate" &&
        inner !== "Divide" &&
        inner !== "Multiply"
      )
        return part;
      const [minus, size] = signOf(part);
      if (minus) negative = !negative;
      return size;
    });
    return [negative, [kind, ...rest]];
  }
  return [false, tree];
}

function sum(terms: Tree[]): string {
  const sorted = [...terms];
  const degrees = terms.map(degreeOf);
  // The highest power first, when it is a polynomial in one name.
  if (degrees.every((one) => one !== null) && !isTurns(terms)) {
    const used = new Set(degrees.map((one) => one.name).filter(Boolean));
    if (used.size === 1)
      sorted.sort((a, b) => degreeOf(b)!.degree - degreeOf(a)!.degree);
    // 1 − x², not −x² + 1.
    if (signOf(sorted[0])[0] && !signOf(sorted[sorted.length - 1])[0]) sorted.reverse();
  }
  // Not a minus first when something else can be.
  if (signOf(sorted[0])[0] && !degrees.every((one) => one !== null)) {
    const first = sorted.findIndex((one) => !signOf(one)[0]);
    if (first > 0) sorted.unshift(...sorted.splice(first, 1));
  }
  return sorted
    .map((term, n) => {
      const [negative, size] = signOf(term);
      const tex = at(size, LOOSE.sum + 0.5);
      return n === 0 ? (negative ? `-${tex}` : tex) : `${negative ? "-" : "+"}${tex}`;
    })
    .join("");
}

/** π/6 + 2πn, where the turns come last. */
const isTurns = (terms: Tree[]): boolean =>
  terms.some(
    (term) =>
      hasHead(term, "Multiply") &&
      someTree(term, (at) => at === "Pi") &&
      someTree(term, (at) => at === "n" || at === "k"),
  );

/** The power of the one name in a term such as 3x², or null when it isn't that simple. */
function degreeOf(tree: Tree): { name: string; degree: number } | null {
  const [, size] = signOf(tree);
  if (typeof size === "number") return { name: "", degree: 0 };
  if (typeof size === "string")
    return /^[A-Z]\w+/.test(size) ? { name: "", degree: 0 } : { name: size, degree: 1 };
  const all = parts(size);
  switch (head(size)) {
    case "Power":
      return typeof all[0] === "string" &&
        typeof all[1] === "number" &&
        all[1] > 0 &&
        all[0] !== "ExponentialE"
        ? { name: all[0], degree: all[1] }
        : null;
    case "Divide":
      return typeof all[1] === "number" ? degreeOf(all[0]) : null;
    case "Sqrt":
      return typeof all[0] === "number" ? { name: "", degree: 0 } : null;
    case "Multiply": {
      let found = { name: "", degree: 0 };
      for (const part of all) {
        const one = degreeOf(part);
        if (!one) return null;
        if (one.name && found.name) return null;
        if (one.name) found = one;
      }
      return found;
    }
    default:
      return null;
  }
}

/** A product with its divisions and negative powers gathered under one line. */
function product(tree: Tree): Written {
  const above: Tree[] = [];
  const below: Tree[] = [];
  let negative = false;
  const add = (one: Tree, side: Tree[], other: Tree[]) => {
    if (typeof one === "number") {
      if (one < 0) negative = !negative;
      if (Math.abs(one) !== 1) side.push(Math.abs(one));
      return;
    }
    const all = parts(one);
    switch (head(one)) {
      case "Negate":
        negative = !negative;
        add(all[0], side, other);
        return;
      case "Multiply":
        for (const part of all) add(part, side, other);
        return;
      case "Divide":
        add(all[0], side, other);
        add(all[1], other, side);
        return;
      case "Power": {
        if (goesUnder(all[1])) {
          const [, size] = signOf(all[1]);
          add(size === 1 ? all[0] : ["Power", all[0], size], other, side);
          return;
        }
      }
    }
    side.push(one);
  };
  add(tree, above, below);
  const sign = negative ? "-" : "";
  if (below.length > 0) {
    const top = above.length ? factors(above, true) : "1";
    return {
      tex: `${sign}\\frac{${top}}{${factors(below, true)}}`,
      hold: negative ? LOOSE.negative : LOOSE.product + 0.5,
    };
  }
  return {
    tex: `${sign}${above.length ? factors(above, !negative) : "1"}`,
    hold: negative
      ? LOOSE.negative
      : above.length === 1
        ? write(above[0]).hold
        : LOOSE.product,
  };
}

/** Where a factor stands: numbers, roots, names, powers of e, brackets, then functions. */
function rank(tree: Tree): number {
  if (typeof tree === "number") return 0;
  if (typeof tree === "string") return tree === "Pi" ? 2 : 3;
  const [base, exponent] = parts(tree);
  switch (tree[0]) {
    case "Sqrt":
      return typeof base === "number" ? 1 : 4;
    case "Power":
      if (base === "ExponentialE") return 5;
      if (typeof base === "number") return typeof exponent === "number" ? 0 : 2.5;
      return rank(base) === 3 ? 3 : Math.max(4, rank(base));
    case "Add":
      return 6;
    case "Factorial":
      return 3.5;
  }
  return tree[0] in FUNCTION_TEX || tree[0] === "Log" ? 7 : 5.5;
}

function factors(all: Tree[], alone: boolean): string {
  if (all.length === 1) return alone ? writeTex(all[0]) : at(all[0], LOOSE.product);
  const sorted = all
    .map((one, n) => ({ one, n }))
    .sort((a, b) => rank(a.one) - rank(b.one) || a.n - b.n)
    .map(({ one }) => one);
  let tex = "";
  sorted.forEach((one, n) => {
    const last = n === sorted.length - 1;
    const piece = at(one, last ? LOOSE.product : LOOSE.product + 0.01);
    // sin x cos x needs its brackets only before a letter or a number: sin(x) y.
    const written = !last && rank(one) === 7 ? closed(one) : piece;
    const digits = /^\d/.test(written);
    tex +=
      digits && n > 0
        ? `\\cdot ${written}`
        : /[a-zA-Z]$/.test(tex) && /^[a-zA-Z]/.test(written) && /\\[a-zA-Z]+$/.test(tex)
          ? ` ${written}`
          : written;
  });
  return tex;
}

/** A function whose end shows without brackets when another one follows. */
const closed = (tree: Tree): string => {
  const tex = writeTex(tree);
  return /(?:\)|\||\})$/.test(tex) ? tex : `${tex}\\,`;
};
