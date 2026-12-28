// Reads what someone wrote, LaTeX, into a tree. Compute Engine's parser does the reading; this
// settles what it leaves open, such as whether T(5) is a function or a product, and turns away
// what the rest of the package can't work with.

import { ComputeEngine } from "@cortex-js/compute-engine";
import { MAX_TEX } from "./model.js";
import {
  FUNCTIONS,
  HEADS,
  RELATIONS,
  fill,
  hasHead,
  head,
  isBranch,
  isRelation,
  likeliest,
  mapTree,
  names,
  parts,
  type Branch,
  type Tree,
} from "./tree.js";

/** Why a formula can't be read. The app puts it into words. */
export type ReadProblem =
  | { why: "empty" }
  /** Something is missing or left over, such as x + */
  | { why: "unfinished" }
  /** 0,5 can be a decimal or two numbers. */
  | { why: "decimalComma" }
  /** f(x) without an f on the lines above. */
  | { why: "unknownFunction"; name: string }
  /** A function of two gets one, or the other way round. */
  | { why: "howMany"; name: string; wants: number }
  /** A function in pieces, at a place where none of them holds. */
  | { why: "nowhere" }
  /** Read, but nothing here can work with it. */
  | { why: "unsupported"; what: string }
  | { why: "tooLong" };

export class ReadError extends Error {
  constructor(readonly problem: ReadProblem) {
    super(problem.why);
  }
}

/** The functions defined so far, by name, each with the names of what it takes. */
export type Known = Record<string, string[]>;

/** Stands in for what y takes, while y is the function that a differential equation asks for. */
const SOUGHT: string[] = [];

let shared: ComputeEngine | null = null;
/** One engine for the whole worker. */
export const engine = (): ComputeEngine => (shared ??= new ComputeEngine());

type Raw = unknown;

/** Heads written differently in Compute Engine's tree. */
const RENAME: Record<string, string> = {
  Subtract: "Minus",
  Rational: "Divide",
  Arccot: "ArccotOf",
  Ceiling: "Ceil",
  GammaFn: "Gamma",
};

const SINGLE = /^[A-Za-z]$|^(?:[A-Za-z]|[a-z]+)_\w+$/;

/** The names people use for functions: f(x) without an f defined is a slip, not f times x. */
const LIKELY_FUNCTIONS = new Set(["f", "g", "h"]);

export function readTex(tex: string, known: Known = {}): Tree {
  const text = tidy(tex);
  if (!text) throw new ReadError({ why: "empty" });
  if (text.length > MAX_TEX) throw new ReadError({ why: "tooLong" });
  if (/(?:^|[^\d.])\d+,\d/.test(outside(text)))
    throw new ReadError({ why: "decimalComma" });
  let raw: Raw;
  try {
    raw = engine().parse(text, { form: "raw" }).json;
  } catch {
    throw new ReadError({ why: "unfinished" });
  }
  const sought = Object.fromEntries(
    [...text.matchAll(/(?<![a-zA-Z\\])([a-zA-Z])\s*(?:'|\^\s*\{?\s*\\prime)/g)]
      .filter(([, name]) => !Object.hasOwn(known, name))
      .map(([, name]) => [name, SOUGHT]),
  );
  const tree = settle(raw, { ...known, ...sought });
  // Nothing can be done with a point but look at it.
  if (parts(tree).some((part) => hasHead(part, "Point")))
    throw new ReadError({ why: "unfinished" });
  // An i that a sum doesn't count with is the imaginary unit.
  return names(tree).includes("i") && !Object.hasOwn(known, "i")
    ? fill(tree, { i: "ImaginaryUnit" })
    : tree;
}

function tidy(tex: string): string {
  return (
    tex
      // A decimal comma written so that LaTeX sets it right: Compute Engine drops it.
      .replace(/(\d)\{,\}(\d)/g, "$1.$2")
      .replace(/\\placeholder(?:\[[^\]]*\])?\{[^{}]*\}/g, "\\square")
      .replace(/\\(?:displaystyle|textstyle|nonumber|notag)\b/g, "")
      .replace(/\\label\{[^{}]*\}/g, "")
      .replace(/\\(?:tag)\*?\{[^{}]*\}/g, "")
      .replace(/[.,;]\s*$/, "")
      // The words between the pieces of a function, in the languages of the apps.
      .replace(
        /\\(?:text|textrm|mathrm)\{\s*(?:if|for|when|als|voor|wenn|falls|f[uü]r|si|pour|para)\s*\}/g,
        " ",
      )
      .replace(
        /&\s*\\(?:text|textrm|mathrm)\{\s*(?:else|otherwise|anders|sonst|sinon|si no|en otro caso|autrement)\s*\}/g,
        "",
      )
      // The words between two solutions, in the languages of the apps.
      .replace(/\\(?:text|textrm|mathrm)\{\s*(?:or|of|oder|ou|o)\s*\}/g, "\\lor ")
      // Both at once: x₁,₂ = (6 ± 4)/2.
      .replace(/([a-zA-Z])_\{\s*1\s*,\s*2\s*\}/g, "$1")
      // ln x · x is x ln x; Compute Engine takes the whole product into the logarithm.
      .replace(
        /(\\(?:ln|log|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh)(?:\s*[_^]\s*(?:\w|\{[^{}]*\}))*)\s*(\\(?!cdot|times|left|frac)[a-z]+|(?<![a-z])[a-zA-Z]|\d+)(?=\s*\\(?:cdot|times)(?![a-z]))/g,
        "$1($2)",
      )
      // sin x (1 − cos x) is a product too, unlike sin 2x.
      .replace(
        /(\\(?:ln|log|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh)(?:\s*[_^]\s*(?:\w|\{[^{}]*\}))*)\s*(\\(?:alpha|beta|gamma|delta|theta|varphi|phi|omega|lambda|mu|pi)(?![a-z])|(?<![a-z])[a-zA-Z])(?=\s*(?:\(|\\left\s*\(|\[|\\left\s*\[|\\frac))/g,
        "$1($2)",
      )
      .trim()
  );
}

/** What stands outside all brackets and braces, where a comma can only be a slip or a list. */
function outside(text: string): string {
  let depth = 0;
  let kept = "";
  for (const sign of text) {
    if ("([{".includes(sign)) depth++;
    else if (")]}".includes(sign)) depth--;
    else if (depth === 0) kept += sign;
  }
  return kept;
}

const isRaw = (raw: Raw): raw is [string, ...Raw[]] =>
  Array.isArray(raw) && typeof raw[0] === "string";

/** Compute Engine's answers go through here too, so its trees and ours are the same. */
export function settle(raw: Raw, known: Known = {}): Tree {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") return nameOf(raw);
  if (!isRaw(raw)) {
    const value = raw as { num?: string; sym?: string; fn?: Raw } | null;
    if (value?.num !== undefined) return numberOf(value.num);
    if (value?.sym !== undefined) return nameOf(value.sym);
    if (value?.fn !== undefined) return settle(value.fn, known);
    throw new ReadError({ why: "unfinished" });
  }
  const [kind, ...rest] = raw;
  const each = () => rest.map((part) => settle(part, known));

  switch (kind) {
    case "Error":
    case "Nothing":
      throw new ReadError({ why: "unfinished" });
    case "Hold":
      return settle(rest[0], known);
    case "Delimiter":
      return bracketed(rest, known);
    case "Sequence": {
      if (rest.length === 1) return settle(rest[0], known);
      // Also where something is left over: its Error says so.
      const all = each();
      if (all.every((one) => RELATIONS.includes(head(one) as never)))
        return ["List", ...all];
      throw new ReadError({ why: "unfinished" });
    }
    case "Which":
      return pieces(rest, known);
    case "InvisibleOperator":
      return product(rest, known);
    case "Apply":
      return applied(rest, known);
    case "Subtract": {
      const [a, b] = each() as [Tree, Tree];
      return flat("Add", [a, negate(b)]);
    }
    case "Negate":
      return negate(settle(rest[0], known));
    case "Add":
    case "Multiply":
      return flat(kind, each());
    case "Rational":
    case "Divide": {
      const [a, b] = each() as [Tree, Tree];
      return ["Divide", a, b];
    }
    case "Power": {
      // P(1 + r)^n is P times a power, unless P is a function.
      const [base, exponent] = rest;
      // [F]₀¹, what an integral with bounds comes to.
      if (isRaw(base) && base[0] === "At" && isRaw(base[1]) && base[1][0] === "List")
        return between(base[1][1], base[2], exponent, known);
      if (isRaw(base) && isProduct(base, known))
        return flat("Multiply", [
          nameOf(base[0]),
          ["Power", settle(base[1], known), settle(exponent, known)],
        ]);
      return ["Power", ...each()];
    }
    case "EvaluateAt":
      return between(rest[0], rest[1], rest[2], known);
    case "Square":
      return ["Power", settle(rest[0], known), 2];
    case "Exp":
      return ["Power", "ExponentialE", settle(rest[0], known)];
    case "Lb":
      return ["Log", settle(rest[0], known), 2];
    case "Lg":
      return ["Log", settle(rest[0], known), 10];
    case "Log": {
      const [x, base] = each() as [Tree, Tree | undefined];
      return ["Log", x, base ?? 10];
    }
    case "Ln": {
      const [x, base] = each() as [Tree, Tree | undefined];
      return base === undefined ? ["Ln", x] : ["Log", x, base];
    }
    case "Root": {
      const [x, degree] = each() as [Tree, Tree];
      return degree === 2 ? ["Sqrt", x] : ["Root", x, degree];
    }
    case "Degrees":
      return ["Divide", ["Multiply", settle(rest[0], known), "Pi"], 180];
    case "Measurement":
      return plusMinus(each() as [Tree, Tree]);
    case "Prime":
      return ["Prime", nameOf(String(rest[0])), (rest[1] as number | undefined) ?? 1];
    case "Equal":
    case "Less":
    case "LessEqual":
    case "Greater":
    case "GreaterEqual":
    case "NotEqual": {
      const sides = each();
      // x = (6 ± 4)/2 is two equations, the first with every + and the second with every −.
      if (kind === "Equal" && sides.some((side) => hasHead(side, "Or")))
        return [
          "Or",
          ...[0, 1].map((n): Tree => [
            "Equal",
            ...sides.map((side) =>
              mapTree(side, (at) => (head(at) === "Or" ? parts(at)[n] : at)),
            ),
          ]),
        ];
      if (sides.length === 2) return [kind, ...sides];
      // 1 < x < 3
      return ["And", ...sides.slice(1).map((side, n): Tree => [kind, sides[n], side])];
    }
    case "Element": {
      // x ∈ {1, 4}, a set of solutions.
      const [x, set] = rest;
      if (isRaw(set) && set[0] === "Set") {
        const members = set.slice(1).map((one) => settle(one, known));
        return ["Or", ...members.map((one): Tree => ["Equal", settle(x, known), one])];
      }
      throw new ReadError({ why: "unsupported", what: "∈" });
    }
    case "Matrix":
      return ["Matrix", settle(rest[0], known)];
    case "D": {
      const [body, over, more] = rest;
      // D(x), a function called D.
      if (over === undefined) return named("D", [settle(body, known)], known);
      const by = settle(over, known);
      if (typeof by !== "string")
        throw new ReadError({ why: "unsupported", what: "\\frac{d}{dx}" });
      const inner = settle(body, known);
      // dy/dx, with y the function that is looked for.
      if (typeof inner === "string" && inner !== by && !(inner in known))
        return ["Prime", inner, 1, by];
      if (head(inner) === "Prime")
        return ["Prime", parts(inner)[0], (parts(inner)[1] as number) + 1, by];
      const once: Tree = ["D", inner, by];
      return typeof more === "number" && more > 1
        ? Array.from({ length: more - 1 }).reduce<Tree>((f) => ["D", f, by], once)
        : once;
    }
    case "Integrate":
    case "Sum":
    case "Product":
      return ranged(kind, rest, known);
    case "Limit": {
      const [f, at, side] = rest;
      if (!isRaw(f) || f[0] !== "Function" || typeof f[2] !== "string")
        throw new ReadError({ why: "unfinished" });
      return [
        "Limit",
        settle(f[1], known),
        nameOf(f[2]) as string,
        settle(at, known),
        typeof side === "number" ? side : 0,
      ];
    }
    case "ArbitraryConstant":
      return `C_${String(rest[0])}`;
    case "Complex": {
      const [real, imaginary] = each() as [Tree, Tree];
      const second: Tree =
        imaginary === 1 ? "ImaginaryUnit" : ["Multiply", imaginary, "ImaginaryUnit"];
      return real === 0 ? second : ["Add", real, second];
    }
    case "Tuple":
    case "Pair":
    case "Limits":
      return ["Tuple", ...each()];
  }
  if (kind.length === 1 || Object.hasOwn(known, kind))
    return named(kind, each(), known);
  const mine = RENAME[kind] ?? kind;
  if (!HEADS.has(mine)) throw new ReadError({ why: "unsupported", what: kind });
  if ((FUNCTIONS as readonly string[]).includes(mine) && rest.length !== 1)
    throw new ReadError({ why: "unfinished" });
  return [mine, ...each()];
}

function nameOf(name: string): Tree {
  switch (name) {
    case "e":
      return "ExponentialE";
    case "i":
      return "i";
    case "Infinity":
      return "PositiveInfinity";
    case "Nothing":
    case "Missing":
      throw new ReadError({ why: "unfinished" });
    case "Half":
      return ["Divide", 1, 2];
    case "ComplexInfinity":
    case "Undefined":
    case "NaN":
      throw new ReadError({ why: "unsupported", what: name });
    default:
      return name;
  }
}

function numberOf(text: string): Tree {
  const plain = text.replace(/\((\d+)\)/, "");
  if (/^[-+]?(?:inf|Infinity)/i.test(plain))
    return plain.startsWith("-") ? "NegativeInfinity" : "PositiveInfinity";
  const value = Number(plain);
  if (Number.isNaN(value)) throw new ReadError({ why: "unsupported", what: text });
  return value;
}

const negate = (tree: Tree): Tree =>
  typeof tree === "number"
    ? -tree
    : tree === "PositiveInfinity"
      ? "NegativeInfinity"
      : ["Negate", tree];

/** (a + b) + c is a + b + c. */
function flat(kind: "Add" | "Multiply", all: Tree[]): Tree {
  const terms = all.flatMap((one) => (head(one) === kind ? parts(one) : [one]));
  return terms.length === 1 ? terms[0] : [kind, ...terms];
}

function bracketed(rest: Raw[], known: Known): Tree {
  const [inside] = rest;
  if (inside === undefined) throw new ReadError({ why: "unfinished" });
  // (4 sin t, 2 cos t)
  if (isRaw(inside) && inside[0] === "Sequence" && inside.length === 3) {
    const both = inside.slice(1).map((one) => settle(one, known));
    if (!both.some((one) => isRelation(one) || hasHead(one, "Point", "Matrix")))
      return ["Point", ...both];
  }
  return settle(inside, known);
}

/** The pieces of a function, each with where it holds. */
function pieces(rest: Raw[], known: Known): Tree {
  const all: Tree[] = [];
  for (let n = 0; n < rest.length; n += 2) {
    const [where, is] = [rest[n], settle(rest[n + 1], known)];
    // x + y &= 1 is an equation that is lined up with others.
    if (isRelation(is)) throw new ReadError({ why: "unsupported", what: "\\{" });
    if (where === "True") return all.length ? ["Which", ...all, is] : is;
    const condition = settle(where, known);
    if (!isRelation(condition) && head(condition) !== "And" && head(condition) !== "Or")
      throw new ReadError({ why: "unfinished" });
    all.push(condition, is);
  }
  return ["Which", ...all];
}

/** The parts of a bracket: f(x, y) has two. */
function insideOf(raw: Raw): Raw[] | null {
  if (!isRaw(raw) || raw[0] !== "Delimiter") return null;
  const inside = raw[1];
  return isRaw(inside) && inside[0] === "Sequence" ? inside.slice(1) : [inside];
}

/** Things written next to each other: 2x is a product, f(x) a function's value if there is an f. */
function product(rest: Raw[], known: Known): Tree {
  const factors: Tree[] = [];
  for (let n = 0; n < rest.length; n++) {
    const one = rest[n];
    const next = rest[n + 1];
    const inside = typeof one === "string" ? insideOf(next) : null;
    if (typeof one === "string" && inside && Object.hasOwn(known, one)) {
      factors.push(
        named(
          one,
          inside.map((part) => settle(part, known)),
          known,
        ),
      );
      n++;
      continue;
    }
    if (typeof one === "string" && inside && LIKELY_FUNCTIONS.has(one))
      throw new ReadError({ why: "unknownFunction", name: one });
    factors.push(settle(one, known));
  }
  return flat("Multiply", factors);
}

/** Whether a capital with brackets after it, which Compute Engine takes for a function, is one. */
const isProduct = (raw: [string, ...Raw[]], known: Known): boolean =>
  raw[0].length === 1 && raw.length === 2 && !Object.hasOwn(known, raw[0]);

/** A letter with brackets after it. */
function named(name: string, values: Tree[], known: Known): Tree {
  const takes = known[name];
  if (takes === SOUGHT && values.length === 1)
    // y(x) is y; y(0) is a condition.
    return typeof values[0] === "string" ? name : ["Call", name, values[0]];
  if (takes) {
    if (takes.length !== values.length)
      throw new ReadError({ why: "howMany", name, wants: takes.length });
    return ["Call", name, ...values];
  }
  if (values.length !== 1) throw new ReadError({ why: "unknownFunction", name });
  // P(1 + r): a product.
  return flat("Multiply", [nameOf(name), values[0]]);
}

/** f'(x), and sin⁻¹(x). */
function applied(rest: Raw[], known: Known): Tree {
  const [what, ...values] = rest;
  if (isRaw(what) && what[0] === "InverseFunction") {
    const inverse = `Arc${String(what[1]).toLowerCase()}`;
    if (HEADS.has(inverse) && values.length === 1)
      return [inverse, settle(values[0], known)];
  }
  if (isRaw(what) && what[0] === "Derivative" && typeof what[1] === "string") {
    const name = what[1];
    const times = typeof what[2] === "number" ? what[2] : 1;
    const takes = known[name];
    if (!takes || takes === SOUGHT)
      return ["Prime", name, times, ...values.map((one) => settle(one, known))];
    if (takes.length !== 1)
      throw new ReadError({ why: "howMany", name, wants: takes.length });
    // The derivative first, the value after: a name of its own keeps the two apart.
    let body: Tree = ["Call", name, takes[0]];
    for (let n = 0; n < times; n++) body = ["D", body, takes[0]];
    return ["Call", "\u2032", body, takes[0], settle(values[0], known)];
  }
  if (typeof what === "string") return settle([what, ...values], known);
  throw new ReadError({ why: "unsupported", what: "f" });
}

/** F at one end less F at the other; with one end only, F there. */
function between(body: Raw, from: Raw, to: Raw, known: Known): Tree {
  if (body === undefined || from === undefined)
    throw new ReadError({ why: "unfinished" });
  const whole = settle(body, known);
  const ends = [from, to]
    .filter((one) => one !== undefined)
    .map((one) => settle(one, known));
  // The x of x = 0, or else the one letter it can be.
  const own = ends.find((one) => head(one) === "Equal");
  const name = own ? parts(own)[0] : likeliest(names(whole));
  const at = ends.map((one) => (head(one) === "Equal" ? parts(one)[1] : one));
  const filled = at.map((one) =>
    typeof name === "string" ? fill(whole, { [name]: one }) : whole,
  );
  return filled.length === 1 ? filled[0] : flat("Add", [filled[1], negate(filled[0])]);
}

function plusMinus([a, b]: [Tree, Tree]): Tree {
  return a === 0
    ? ["Or", b, negate(b)]
    : ["Or", flat("Add", [a, b]), flat("Add", [a, negate(b)])];
}

function ranged(kind: string, rest: Raw[], known: Known): Tree {
  const [f, over, ...more] = rest;
  if (more.length > 0) {
    // ∫∫ f dx dy: the inner one first.
    const inner = ranged(kind, [f, over], known);
    return ranged(kind, [inner, ...more], known);
  }
  const body = settle(f, known);
  if (over === undefined) throw new ReadError({ why: "unfinished" });
  if (typeof over === "string") {
    if (kind !== "Integrate") throw new ReadError({ why: "unfinished" });
    return [kind, body, nameOf(over)];
  }
  const range = settle(over, known);
  const [name, from, to] = parts(range);
  if (typeof name !== "string") throw new ReadError({ why: "unfinished" });
  if (from === undefined && kind === "Integrate") return [kind, body, name];
  if (from === undefined || to === undefined)
    throw new ReadError({ why: "unfinished" });
  return [kind, body, ["Tuple", name, from, to] as Branch];
}

/**
 * What a line defines, such as T(t) = 20 + 70e^{-kt} or k = 5, before the line itself is read.
 * Of g(z) = (z + 1)^2 = z^2 + 2z + 1 the first form counts; a = b = c defines nothing.
 */
export function definitionIn(
  tex: string,
): { name: string; takes: string[]; body: string } | null {
  // The < in the pieces of a function has nothing to do with the line itself.
  const cases: string[] = [];
  const whole = tidy(tex).replace(
    /\\begin\{cases\}.*?\\end\{cases\}/gs,
    (one) => `§${cases.push(one) - 1}§`,
  );
  const match =
    /^\s*(\\?[A-Za-z]+(?:_(?:\w|\{\w+\}))?)\s*(?:(?:\\left)?\(([^()=]*?)(?:\\right)?\))?\s*(?::=|=)([^=<>]+)(=[^<>]+)?$/.exec(
      whole,
    );
  if (!match) return null;
  const name = asName(match[1]);
  if (!name || (match[4] && asName(match[3]))) return null;
  const takes = match[2] === undefined ? [] : match[2].split(",").map(asName);
  if (takes.some((one) => !one)) return null;
  return {
    name,
    takes: takes as string[],
    body: match[3].replace(/§(\d+)§/g, (_, n) => cases[n]),
  };
}

/** What already has a meaning: sin(x) = 1/2 is an equation, not a function called sin. */
const TAKEN =
  /^\\(?:arc|ar)?(?:sin|cos|tan|cot|sec|csc)h?$|^\\(?:ln|log|lg|lb|exp|det|min|max|gcd|lcm|lim|arg|dim|ker|sup|inf|infty|pi|deg)$/;

/** One name in LaTeX as the trees have it: \theta is theta, x_{1} is x_1. */
function asName(tex: string): string | null {
  const bare = tex.trim();
  if (!/^(?:[A-Za-z]|\\[A-Za-z]+)(?:_(?:\w|\{\w+\}))?$/.test(bare)) return null;
  if (TAKEN.test(bare.replace(/_.*$/, ""))) return null;
  const raw = engine().parse(bare, { form: "raw" }).json;
  if (typeof raw !== "string" || raw === "e" || raw === "Pi") return null;
  return SINGLE.test(raw) || /^[a-zA-Z]+$/.test(raw) ? raw : null;
}

/** The functions' bodies in place of their names, so what is left stands on its own. */
export function unfold(
  tree: Tree,
  functions: Record<string, { takes: string[]; body: Tree }>,
  replace: (body: Tree, values: Record<string, Tree>) => Tree,
): Tree {
  if (!isBranch(tree)) return tree;
  if (tree[0] === "Call") {
    if (tree[1] === "\u2032") {
      const body = unfold(tree[2], functions, replace);
      const at = unfold(tree[4], functions, replace);
      const name = tree[3] as string;
      // At the name itself, f'(x), it is just the derivative.
      return at === name ? body : ["Call", "\u2032", body, name, at];
    }
    const known = functions[tree[1] as string];
    const values = tree
      .slice(2)
      .map((part) => unfold(part as Tree, functions, replace));
    if (!known) return ["Call", tree[1], ...values];
    return replace(
      known.body,
      Object.fromEntries(known.takes.map((name, n) => [name, values[n]])),
    );
  }
  return [tree[0], ...parts(tree).map((part) => unfold(part, functions, replace))];
}
