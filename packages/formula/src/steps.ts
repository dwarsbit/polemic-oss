// The steps to an answer: each is a formula and the rule that leads to it. The app has the words.

import type { Expression } from "@cortex-js/compute-engine";
import { attempt, box, divisor, fromEngine } from "./ce.js";
import { fits, sameValue, solves } from "./check.js";
import { compile, evaluate, slope } from "./evaluate.js";
import { isolate } from "./isolate.js";
import { easy, solveEquation } from "./solve.js";
import type { Answer, Task } from "./task.js";
import { withoutWork } from "./work.js";
import { fill, head, minus, names, parts, sameTree, type Tree } from "./tree.js";

export interface Step {
  tree: Tree;
  rule: Rule;
  /** What the words mention, such as what both sides are divided by. */
  with: Tree[];
  /** For what doesn't fit where the work started: what the equation then says, such as 2 = −2. */
  gives?: (Tree | null)[];
}

export const RULES = [
  // Equations
  "add",
  "subtract",
  "multiply",
  "divide",
  "times-minus-one",
  "swap-fraction",
  "square",
  "raise",
  "root",
  "square-root",
  "absolute",
  "logarithm",
  "logarithm-divide",
  "exponential",
  "power-of",
  "each-apart",
  "move-terms",
  "linear",
  "quadratic-formula",
  "one-is-zero",
  "rational-roots",
  "other-roots",
  "clear-denominators",
  "square-both-sides",
  "substitute",
  "substituted",
  "solve-substituted",
  "back-substitute",
  "inverse-sine",
  "inverse-cosine",
  "inverse-tangent",
  "check",
  "all-turns",
  // Derivatives
  "sum-rule",
  "constant-multiple",
  "product-rule",
  "quotient-rule",
  "power-rule",
  "chain-rule",
  "known-derivative",
  "exponential-rule",
  "general-power-rule",
  // Integrals, from the server
  "integral-known",
  "integral-power",
  "integral-sum",
  "integral-constant",
  "integral-by-parts",
  "integral-substitute",
  "integral-back",
  "integral-fractions",
  "integral-rewrite",
  "integral-solve-for",
  "fill-in-bounds",
  // Two sides that are equal
  "start",
  "write-in-sin-cos",
  "split-angles",
  "one-fraction",
  "times-top-and-bottom",
  "pythagoras",
  "cancel",
  "factor",
  "expand",
  "log-rules",
  "simplify",
] as const;
export type Rule = (typeof RULES)[number];

const SOLVE: Record<string, Rule> = {
  "solve.move-terms": "move-terms",
  "solve.linear": "linear",
  "solve.quadratic-formula": "quadratic-formula",
  "solve.quadratic-formula-positive": "quadratic-formula",
  "solve.quadratic-formula-negative": "quadratic-formula",
  "solve.rational-roots": "rational-roots",
  "solve.polynomial-roots": "other-roots",
  "solve.clear-denominators": "clear-denominators",
  "solve.square-both-sides": "square-both-sides",
  "solve.substitute": "substitute",
  "solve.substituted-equation": "substituted",
  "solve.back-substitute": "back-substitute",
  "solve.exponential": "logarithm",
  "solve.exponential-natural": "logarithm",
  "solve.expand": "expand",
  "solve.sine": "inverse-sine",
  "solve.sine-second-branch": "inverse-sine",
  "solve.cosine": "inverse-cosine",
  "solve.cosine-second-branch": "inverse-cosine",
  "solve.tangent": "inverse-tangent",
  "solve.absolute-value-positive": "absolute",
  "solve.absolute-value-negative": "absolute",
};

const DERIVE: Record<string, Rule> = {
  "derivative.sum-rule": "sum-rule",
  "derivative.constant-multiple": "constant-multiple",
  "derivative.product-rule": "product-rule",
  "derivative.quotient-rule": "quotient-rule",
  "derivative.power-rule": "power-rule",
  "derivative.chain-rule": "chain-rule",
  "derivative.known-derivative": "known-derivative",
  "derivative.exponential-rule": "exponential-rule",
  "derivative.general-power-rule": "general-power-rule",
  "derivative.simplify": "simplify",
};

/** The steps the browser knows by itself. Null for what only the server can explain. */
export function stepsHere(given: Task, answer: Answer): Step[] | null {
  if (answer.kind === "equal") return answer.steps;
  const task = withoutWork(given);
  if (
    task.do === "solve" &&
    given.do === "solve" &&
    !sameTree(task.equation, given.equation)
  ) {
    // The derivative in f'(x) = 0 is the first thing to do.
    const steps = stepsHere(task, answer);
    return steps && [{ tree: task.equation, rule: "simplify", with: [] }, ...steps];
  }
  if (
    task.do === "solve" &&
    answer.kind === "solutions" &&
    !answer.between &&
    !answer.complex
  )
    return solveSteps(task.equation, task.name, answer);
  if (task.do === "calculate" && head(task.tree) === "D" && answer.kind === "value")
    return deriveSteps(task.tree, answer.tree);
  return null;
}

type Solutions = Extract<Answer, { kind: "solutions" }>;

const either = (name: string, all: Tree[]): Tree =>
  all.length === 1
    ? ["Equal", name, all[0]]
    : ["Or", ...all.map((one): Tree => ["Equal", name, one])];

function solveSteps(equation: Tree, name: string, answer: Solutions): Step[] | null {
  const own = isolate(equation, name);
  const found = answer.found.map(([one]) => one);
  const steps = own ? own.steps : engineSteps(equation, name);
  if (!steps || steps.length === 0) return null;
  const candidates = valuesIn(steps[steps.length - 1].tree, name);
  if (answer.whole) {
    steps.push({ tree: either(name, found), rule: "all-turns", with: [answer.whole] });
    return steps;
  }
  if (candidates.length === 0) return null;
  // What came out on the way but doesn't fit where it started.
  const wrong = candidates.filter(
    (one) => solves([equation], { [name]: one }, null) === false,
  );
  if (wrong.length > 0) {
    steps.push({
      tree: either(name, found),
      rule: "check",
      with: wrong.map((one): Tree => ["Equal", name, one]),
      gives: wrong.map((one) => filledIn(equation, name, one)),
    });
    return steps;
  }
  const last = steps[steps.length - 1];
  if (candidates.length !== found.length) {
    // It says less than the answer: better none than half of them.
    return null;
  }
  steps[steps.length - 1] = { ...last, tree: either(name, found) };
  return steps;
}

/** The values in x = 1 or x = 6. */
export function valuesIn(tree: Tree, name: string): Tree[] {
  if (head(tree) === "Or" || head(tree) === "List")
    return parts(tree).flatMap((one) => valuesIn(one, name));
  return head(tree) === "Equal" && parts(tree)[0] === name ? [parts(tree)[1]] : [];
}

interface Explained {
  steps: { id: string; value: Expression }[];
}

const isQuadraticDone = (step: Step | undefined): boolean =>
  step?.rule === "one-is-zero" || step?.rule === "simplify";

/** ax² + bx + c = 0 by its factors when they are plain, and else by the formula, filled in. */
function quadratic(equation: Tree, name: string): Step[] | null {
  if (head(equation) !== "Equal" || names(equation).join() !== name) return null;
  const f = compile(minus(parts(equation)[0], parts(equation)[1]));
  const at = (x: number) => f({ [name]: x });
  const c = Math.round(at(0));
  const a = Math.round((at(1) + at(-1)) / 2 - c);
  const b = Math.round((at(1) - at(-1)) / 2);
  const right = [0, 1, -1, 2, 3.5].every(
    (x) => Math.abs(at(x) - (a * x * x + b * x + c)) < 1e-9 * (1 + Math.abs(at(x))),
  );
  const under = b * b - 4 * a * c;
  if (!right || a === 0 || under < 0) return null;
  // The smaller one first, also when a is below 0.
  const root = Math.sqrt(under) * Math.sign(a);
  const values = [-1, 1].map((sign) => easy(["Divide", -b + sign * root, 2 * a]));
  if (Number.isInteger(root)) {
    // 2x² − 3x + 1 is (2x − 1)(x − 1).
    let rest = a;
    const factors = [-b - root, -b + root].map((above): Tree => {
      const shared = divisor(Math.abs(above), Math.abs(2 * a)) * Math.sign(a);
      const [p, q] = [above / shared, (2 * a) / shared];
      rest /= q;
      const term: Tree = q === 1 ? name : ["Multiply", q, name];
      return p === 0 ? term : ["Add", term, -p];
    });
    const same = root === 0;
    const all = same ? [["Power", factors[0], 2] as Tree] : factors;
    const product: Tree =
      rest === 1 && all.length === 1
        ? all[0]
        : ["Multiply", ...(rest === 1 ? [] : [rest]), ...all];
    return [
      { tree: ["Equal", product, 0], rule: "factor", with: [] },
      {
        tree: either(name, same ? [values[0]] : values),
        rule: "one-is-zero",
        with: [],
      },
    ];
  }
  const formula = (root: Tree) =>
    [["Negate", root] as Tree, root].map((one): Tree => [
      "Divide",
      b === 0 ? one : ["Add", -b, one],
      2 * a,
    ]);
  const filled = formula(["Sqrt", ["Add", b * b, -4 * a * c]]);
  return [
    { tree: either(name, filled), rule: "quadratic-formula", with: [] },
    {
      tree: either(name, formula(["Sqrt", under]).map(easy)),
      rule: "simplify",
      with: [],
    },
  ];
}

function engineSteps(equation: Tree, name: string): Step[] | null {
  const told = attempt(() =>
    (
      box(equation) as unknown as {
        explain: (what: string, how: object) => Explained;
      }
    ).explain("solve", { variable: name }),
  );
  if (!told) return null;
  const steps: Step[] = [];
  /** Roots found one after the other belong together. */
  let roots: Tree[] = [];
  for (const { id, value } of told.steps) {
    if (id === "solve.validate-roots" || id === "solve.roots") continue;
    const rule = SOLVE[id];
    const read = fromEngine(value);
    if (!rule || read === null) return null;
    const own = valuesIn(read, name);
    const before = steps[steps.length - 1];
    if (own.length > 0) {
      const more = rule === "other-roots" || before?.rule === rule;
      roots = more ? [...roots, ...own] : own;
      const step: Step = { tree: either(name, roots), rule, with: [] };
      if (rule === "quadratic-formula") {
        const way = quadratic(before?.tree ?? equation, name);
        // The formula gives its roots one by one: the second has nothing to add.
        if (way) steps.push(...way);
        else if (before?.rule === rule) steps[steps.length - 1] = step;
        else if (!isQuadraticDone(before)) steps.push(step);
      } else if (before?.rule === rule) steps[steps.length - 1] = step;
      else steps.push(step);
      continue;
    }
    const tree: Tree = head(read) === "List" ? ["Or", ...parts(read)] : read;
    if (before && sameTree(before.tree, tree)) continue;
    steps.push({ tree, rule, with: [] });
    if (rule !== "substituted") continue;
    // u² − 3u + 2 = 0 is an equation of its own: say what u is.
    const [letter] = names(tree);
    const answer = solveEquation(tree, letter);
    if (answer?.kind === "solutions" && !answer.whole && !answer.complex)
      steps.push({
        tree: either(
          letter,
          answer.found.map(([one]) => one),
        ),
        rule: "solve-substituted",
        with: [letter],
      });
  }
  return steps;
}

function deriveSteps(tree: Tree, answer: Tree): Step[] | null {
  const [body, by] = parts(tree);
  if (typeof by !== "string") return null;
  // A second derivative: the first one, then the next.
  if (head(body) === "D") {
    const once = fromEngine(attempt(() => box(body).evaluate()));
    const first = once && deriveSteps(body, once);
    const second = once && deriveSteps(["D", once, by], answer);
    return first && second ? [...first, ...second] : null;
  }
  const explained = attempt(() =>
    (
      box(body) as unknown as { explain: (what: string, how: object) => Explained }
    ).explain("D", { variable: by }),
  );
  if (!explained) return null;
  const f = compile(body);
  const steps: Step[] = [];
  for (const { id, value } of explained.steps) {
    const told = DERIVE[id];
    const read = fromEngine(value);
    if (!told || read === null) return null;
    // Both are called the product rule, but 3x² has only one part to work out.
    const more =
      countOf(read, "D") > countOf(steps[steps.length - 1]?.tree ?? tree, "D");
    const rule = told === "product-rule" && !more ? "constant-multiple" : told;
    const own = compile(read);
    const right = [0.37, 1.21, 2.83].every((x) => {
      const values = Object.fromEntries(
        [...names(tree), ...names(read)].map((name, n) => [name, x + n * 0.31]),
      );
      const [a, b] = [own(values), slope(f, by, values)];
      return (
        !Number.isFinite(a) ||
        !Number.isFinite(b) ||
        Math.abs(a - b) < 1e-4 * Math.max(1, Math.abs(b))
      );
    });
    if (!right) return null;
    const before = steps[steps.length - 1];
    if (before && sameTree(before.tree, read)) continue;
    steps.push({ tree: read, rule, with: [] });
  }
  const last = steps[steps.length - 1];
  if (!last || sameValue(last.tree, answer) === false) return null;
  if (!sameTree(last.tree, answer))
    steps.push({ tree: answer, rule: "simplify", with: [] });
  return steps;
}

const countOf = (tree: Tree, kind: string): number =>
  (head(tree) === kind ? 1 : 0) +
  parts(tree).reduce<number>((sum, part) => sum + countOf(part, kind), 0);

/** What an equation says with a value filled in, for “x = 1 gives 2 = −2”. */
function filledIn(equation: Tree, name: string, value: Tree): Tree | null {
  const sides = parts(fill(equation, { [name]: value })).map((side) => {
    const own = evaluate(side);
    if (!Number.isFinite(own)) return null;
    const short = Number(own.toPrecision(5));
    return Math.abs(short) < 1e-9 ? 0 : short;
  });
  if (sides.some((one) => one === null)) return null;
  return fits([head(equation)!, ...(sides as Tree[])], {})
    ? null
    : [head(equation)!, ...(sides as Tree[])];
}
