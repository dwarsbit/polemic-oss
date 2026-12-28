// Solves an equation the way it is taught, when the unknown is in it once: undo what is done to
// it, from the outside in. Every move is a step to show.

import { easy } from "./solve.js";
import { evaluate } from "./evaluate.js";
import type { Rule, Step } from "./steps.js";
import { head, isBranch, names, parts, type Tree } from "./tree.js";

export interface Isolated {
  /** None when it asks for something that can't be, such as a root below 0. */
  solutions: Tree[];
  steps: Step[];
}

const countOf = (tree: Tree, name: string): number =>
  tree === name
    ? 1
    : parts(tree).reduce<number>((sum, part) => sum + countOf(part, name), 0);

const signed = (tree: Tree): Tree =>
  typeof tree === "number"
    ? -tree
    : head(tree) === "Negate"
      ? parts(tree)[0]
      : ["Negate", tree];

/** Whether a value without letters is under 0; null when it has some. */
const isNegative = (tree: Tree): boolean | null => {
  const value = evaluate(tree);
  return Number.isNaN(value) ? null : value < 0;
};

const NOTHING: Isolated = { solutions: [], steps: [] };

export function isolate(equation: Tree, name: string): Isolated | null {
  if (head(equation) !== "Equal") return null;
  let [left, right] = parts(equation);
  const [a, b] = [countOf(left, name), countOf(right, name)];
  if (a + b !== 1) return null;
  if (b === 1) [left, right] = [right, left];
  return peel(left, easy(right), name, 0);
}

function peel(left: Tree, right: Tree, name: string, depth: number): Isolated | null {
  if (left === name) return { solutions: [right], steps: [] };
  if (!isBranch(left) || depth > 30) return null;
  const all = parts(left);
  const at = all.findIndex((one) => names(one).includes(name));
  if (at < 0) return null;
  const inner = all[at];
  const others = all.filter((_, n) => n !== at);
  const next = (
    now: Tree,
    side: Tree,
    rule: Rule,
    more: Tree[] = [],
  ): Isolated | null => {
    const value = easy(side);
    const rest = peel(now, value, name, depth + 1);
    return (
      rest && {
        solutions: rest.solutions,
        steps: [{ tree: ["Equal", now, value], rule, with: more }, ...rest.steps],
      }
    );
  };
  /** Two ways on, such as u = 2 and u = −2. */
  const both = (now: Tree, side: Tree, rule: Rule): Isolated | null => {
    const value = easy(side);
    if (evaluate(value) === 0) return next(now, 0, rule);
    const [up, low] = [value, easy(signed(value))];
    const [one, two] = [
      peel(now, up, name, depth + 1),
      peel(now, low, name, depth + 1),
    ];
    if (!one || !two) return null;
    if (one.solutions.length === 0 || two.solutions.length === 0) return null;
    const solutions = [...one.solutions, ...two.solutions];
    const split: Step = {
      tree: ["Or", ["Equal", now, up], ["Equal", now, low]],
      rule,
      with: [],
    };
    if (now === name) return { solutions, steps: [split] };
    return {
      solutions,
      steps: [
        split,
        {
          tree: ["Or", ...solutions.map((x): Tree => ["Equal", name, x])],
          rule: "each-apart",
          with: [],
        },
      ],
    };
  };

  switch (left[0]) {
    case "Add": {
      const rest: Tree = others.length === 1 ? others[0] : ["Add", ...others];
      const [kind, moved]: [Rule, Tree] =
        head(rest) === "Negate" || (typeof rest === "number" && rest < 0)
          ? ["add", signed(rest)]
          : ["subtract", rest];
      return next(inner, ["Add", right, signed(rest)], kind, [moved]);
    }
    case "Negate":
      return next(inner, signed(right), "times-minus-one");
    case "Multiply": {
      const rest = easy(others.length === 1 ? others[0] : ["Multiply", ...others]);
      if (evaluate(rest) === 0) return null;
      return head(rest) === "Divide" && names(rest).length === 0
        ? next(
            inner,
            ["Divide", ["Multiply", right, parts(rest)[1]], parts(rest)[0]],
            "multiply",
            [easy(["Divide", parts(rest)[1], parts(rest)[0]])],
          )
        : next(inner, ["Divide", right, rest], "divide", [rest]);
    }
    case "Divide":
      if (at === 0)
        return next(inner, ["Multiply", right, all[1]], "multiply", [all[1]]);
      if (evaluate(right) === 0) return null;
      return next(inner, ["Divide", all[0], right], "swap-fraction");
    case "Sqrt":
      if (isNegative(right)) return NOTHING;
      return next(inner, ["Power", right, 2], "square");
    case "Root":
      return typeof all[1] === "number" && at === 0 && all[1] % 2 === 1
        ? next(inner, ["Power", right, all[1]], "raise", [all[1]])
        : null;
    case "Abs":
      return isNegative(right) ? NOTHING : both(inner, right, "absolute");
    case "Ln":
      return next(inner, ["Power", "ExponentialE", right], "exponential");
    case "Log":
      return at === 0
        ? next(inner, ["Power", all[1], right], "power-of", [all[1]])
        : null;
    case "Power": {
      const [base, exponent] = all;
      if (at === 1) {
        if (evaluate(base) > 0 && evaluate(right) <= 0) return NOTHING;
        if (isNegative(base) || isNegative(right)) return null;
        return base === "ExponentialE"
          ? next(exponent, ["Ln", right], "logarithm")
          : next(
              exponent,
              ["Divide", ["Ln", right], ["Ln", base]],
              "logarithm-divide",
              [["Ln", base]],
            );
      }
      if (typeof exponent !== "number" || !Number.isInteger(exponent) || exponent < 2)
        return null;
      if (exponent % 2 === 1) {
        const negative = isNegative(right);
        if (negative === null) return null;
        const root: Tree = ["Root", negative ? signed(right) : right, exponent];
        return next(base, negative ? ["Negate", root] : root, "root", [exponent]);
      }
      if (isNegative(right)) return null;
      return both(
        base,
        exponent === 2 ? ["Sqrt", right] : ["Root", right, exponent],
        "square-root",
      );
    }
    default:
      return null;
  }
}
