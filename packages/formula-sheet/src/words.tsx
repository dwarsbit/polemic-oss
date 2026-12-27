// What the app says about formulas: why one can't be read, what a step did, what went wrong.

import {
  evaluate,
  fill,
  head,
  isRelation,
  parts,
  writeName,
  writeTex,
  type Ask,
  type Line,
  type ReadProblem,
  type Step,
  type Task,
  type Tree,
  type Unsolved,
  type Verdict,
} from "@scholarkit/formula";
import { t } from "@scholarkit/i18n";
import { rich, type Part } from "@scholarkit/i18n/react";
import type { ReactNode } from "react";
import { Tex } from "./Tex";

const tex: Part = (latex) => <Tex latex={String(latex)} />;
const strong: Part = (text) => <b>{text}</b>;

/** Names in a row, for “Solve for x and y”. */
const listTex = (names: string[]): string => names.map(writeName).join(",\\,");
const treesTex = (trees: Tree[]): string => trees.map(writeTex).join(",\\;");

export function problemWords(problem: ReadProblem): ReactNode {
  switch (problem.why) {
    case "empty":
    case "unfinished":
      return t("This isn’t finished yet, or something in it is missing.");
    case "decimalComma":
      return rich(
        "This comma can mean two things. Write <0>0.5</0> for a decimal, or a semicolon between two numbers.",
        [tex],
      );
    case "unknownFunction":
      return rich(
        "Nothing above defines <0>{name}</0>. Add a line such as <1>{line}</1>",
        [tex, tex],
        {
          name: writeName(problem.name),
          line: `${writeName(problem.name)}(x)=x^2`,
        },
      );
    case "howMany":
      return problem.wants === 1
        ? rich("<0>{name}</0> takes one value.", [tex], {
            name: writeName(problem.name),
          })
        : rich("<0>{name}</0> takes {count} values.", [tex], {
            name: writeName(problem.name),
            count: problem.wants,
          });
    case "nowhere":
      return t("The function has no value there: none of its pieces covers it.");
    case "unsupported":
      return t("Formula can’t work this out yet. You can still use it in your text.");
    case "tooLong":
      return t("This formula is too long. Split it over a few lines.");
  }
}

/** Why there is no answer, and whether trying again can help. */
export function unsolvedWords(why: Unsolved): string {
  switch (why) {
    case "cantTell":
      return t("We couldn’t work this one out.");
    case "offline":
      return t("This one is worked out on our server, and we couldn’t reach it.");
    case "signIn":
      return t("This one is worked out on our server. Sign in to get the answer.");
    case "busy":
      return t("Our server is busy. Wait a minute and try again.");
  }
}

/** What a line asks for, on its right: Solve for x. */
export function taskWords(line: Line, ask: Ask | null): ReactNode {
  if (line.kind === "defines")
    return rich("Defines <0>{name}</0>", [tex], { name: writeName(line.name) });
  if (line.kind !== "task") return ask ? askWords(ask) : null;
  if (ask && ask.do !== "solve") return askWords(ask);
  return ofTask(line.task);
}

function ofTask(task: Task): ReactNode {
  switch (task.do) {
    case "solve":
    case "inequality":
      return askWords({ do: "solve", name: task.name });
    case "system":
      return rich("Solve for <0>{name}</0>", [tex], { name: listTex(task.names) });
    case "ode":
      return askWords({ do: "solve", name: task.of });
    case "equal":
      return askWords({ do: "equal" });
    case "series":
    case "reduce":
    case "simplify":
    case "expand":
    case "factor":
      return askWords({ do: task.do });
    case "calculate":
      switch (head(task.tree)) {
        case "Integrate":
          return t("Integrate");
        case "D":
          return t("Take the derivative");
        case "Limit":
          return t("Find the limit");
      }
      return t("Calculate");
  }
}

function askWords({ do: what, name }: Ask): ReactNode {
  if (what === "solve" && name)
    return rich("Solve for <0>{name}</0>", [tex], { name: writeName(name) });
  return askLabel({ do: what, name });
}

/** The same in plain text, for a menu. */
export function askLabel({ do: what, name }: Ask): string {
  switch (what) {
    case "solve":
      return name ? t("Solve for {name}", { name: plainName(name) }) : t("Solve");
    case "calculate":
      return t("Calculate");
    case "simplify":
      return t("Simplify");
    case "expand":
      return t("Expand the brackets");
    case "factor":
      return t("Factor");
    case "derive":
      return name
        ? t("Take the derivative to {name}", { name: plainName(name) })
        : t("Take the derivative");
    case "integrate":
      return name
        ? t("Integrate over {name}", { name: plainName(name) })
        : t("Integrate");
    case "series":
      return t("Write as a series");
    case "equal":
      return t("Show that both sides are equal");
    case "determinant":
      return t("Find the determinant");
    case "inverse":
      return t("Find the inverse");
    case "eigenvalues":
      return t("Find the eigenvalues");
    case "reduce":
      return t("Row reduce");
  }
}

const GREEK: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  theta: "θ",
  lambda: "λ",
  mu: "μ",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  phi: "φ",
  omega: "ω",
};
export const plainName = (name: string): string => GREEK[name] ?? name.replace("_", "");

/** What was done to get to this step. */
export function stepWords(step: Step): ReactNode {
  const what = treesTex(step.with);
  const one = [tex];
  const values = { what };
  switch (step.rule) {
    case "add":
      return rich("Add <0>{what}</0> to both sides", one, values);
    case "subtract":
      return rich("Subtract <0>{what}</0> from both sides", one, values);
    case "multiply":
      return rich("Multiply both sides by <0>{what}</0>", one, values);
    case "divide":
      return rich("Divide both sides by <0>{what}</0>", one, values);
    case "times-minus-one":
      return rich("Multiply both sides by <0>-1</0>", one);
    case "swap-fraction":
      return t("Multiply by what is below the line, then divide by the other side");
    case "square":
      return t("Square both sides");
    case "raise":
      return rich("Raise both sides to the power <0>{what}</0>", one, values);
    case "root":
      return step.with[0] === 3
        ? t("Take the cube root of both sides")
        : rich("Take the root of degree <0>{what}</0> of both sides", one, values);
    case "square-root":
      return t("Take the root of both sides, which can be above or below 0");
    case "absolute":
      return t("What is between the bars can be above or below 0");
    case "logarithm":
      return rich("Take <0>\\ln</0> of both sides", one);
    case "logarithm-divide":
      return rich(
        "Take <0>\\ln</0> of both sides and divide by <1>{what}</1>",
        [tex, tex],
        values,
      );
    case "exponential":
      return rich("Raise <0>e</0> to the power of both sides", one);
    case "power-of":
      return rich("Raise <0>{what}</0> to the power of both sides", one, values);
    case "each-apart":
      return t("Solve each one");
    case "move-terms":
      return t("Move all terms to one side");
    case "linear":
      return t("Get the unknown on its own");
    case "quadratic-formula":
      return t("Use the quadratic formula");
    case "one-is-zero":
      return t("A product is 0 when one of its factors is");
    case "rational-roots":
      return t("Try the fractions that can be a solution");
    case "other-roots":
      return t("Divide by what you found, and solve what is left");
    case "clear-denominators":
      return t("Multiply by what is below the lines");
    case "square-both-sides":
      return t("Square both sides to remove the root");
    case "substitute":
      return t("Give the part that comes back a letter of its own");
    case "substituted":
      return t("Write the equation with that letter");
    case "solve-substituted":
      return rich("Solve for <0>{what}</0>", one, values);
    case "back-substitute":
      return t("Put back what the letter stands for");
    case "inverse-sine":
      return t("Find the angles with this sine");
    case "inverse-cosine":
      return t("Find the angles with this cosine");
    case "inverse-tangent":
      return t("Find the angle with this tangent");
    case "check":
      return <Checked step={step} />;
    case "all-turns":
      return rich(
        "A full turn gives the same value again, for every whole number <0>{what}</0>",
        one,
        values,
      );
    case "sum-rule":
      return t("Take the derivative of each term");
    case "constant-multiple":
      return t("A number in front stays where it is");
    case "product-rule":
      return t("Use the product rule");
    case "quotient-rule":
      return t("Use the quotient rule");
    case "power-rule":
      return t("Use the power rule");
    case "chain-rule":
      return t("Use the chain rule");
    case "known-derivative":
      return t("Fill in the derivatives you know by heart");
    case "exponential-rule":
      return t("Use the rule for exponentials");
    case "general-power-rule":
      return t("Use the rule for a power with the variable in both places");
    case "integral-known":
      return rich("Integrate <0>{what}</0>", one, values);
    case "integral-power":
      return t("Raise the power by one and divide by it");
    case "integral-sum":
      return t("Integrate each term");
    case "integral-constant":
      return rich("Take <0>{what}</0> out of the integral", one, values);
    case "integral-by-parts":
      return rich(
        "Integrate by parts, with <0>u={u}</0> and <1>dv={dv}</1>",
        [tex, tex],
        {
          u: writeTex(step.with[0] ?? "u"),
          dv: `${writeTex(step.with[1] ?? "v")}\\,d${writeTex(step.with[2] ?? "x")}`,
        },
      );
    case "integral-substitute":
      return rich("Substitute <0>{what}</0>", one, values);
    case "integral-back":
      return rich("Put back <0>{what}</0>", one, values);
    case "integral-fractions":
      return t("Split it into simpler fractions");
    case "integral-rewrite":
      return t("Write it in another way");
    case "integral-solve-for":
      return t("The same integral came back, so solve for it");
    case "fill-in-bounds":
      return t("Fill in both bounds and subtract");
    case "start":
      return t("Left side");
    case "write-in-sin-cos":
      return step.with.length
        ? rich("Use <0>{what}</0>", one, values)
        : t("Write everything with sine and cosine");
    case "split-angles":
      return step.with.length
        ? rich("Use <0>{what}</0>", one, values)
        : t("Write the angles as sums");
    case "one-fraction":
      return t("Write it as one fraction");
    case "times-top-and-bottom":
      return rich("Multiply top and bottom by <0>{what}</0>", one, values);
    case "pythagoras":
      return rich("Use <0>\\sin^2 x+\\cos^2 x=1</0>", one);
    case "cancel":
      return rich("Cancel <0>{what}</0>", one, values);
    case "factor":
      return t("Factor");
    case "expand":
      return t("Expand the brackets");
    case "log-rules":
      return t("Use the rules for logarithms");
    case "simplify":
      return t("Simplify");
  }
}

function Checked({ step }: { step: Step }) {
  return (
    <>
      {t("Check each one in the original equation.")}
      {step.with.map((wrong, n) => {
        const gives = step.gives?.[n];
        return (
          <span key={n}>
            {" "}
            {gives
              ? rich(
                  "<0>{value}</0> gives <1>{gives}</1>, so it isn’t a solution.",
                  [tex, tex],
                  {
                    value: writeTex(wrong),
                    gives: writeTex(gives),
                  },
                )
              : rich(
                  "<0>{value}</0> has no value there, so it isn’t a solution.",
                  [tex],
                  {
                    value: writeTex(wrong),
                  },
                )}
          </span>
        );
      })}
    </>
  );
}

const shortened = (value: number): Tree => {
  const own = Number(value.toPrecision(5));
  return Math.abs(own) < 1e-9 ? 0 : own;
};

/** Two numbers, with as many digits as it takes to see that they differ. */
function apart(one: number, other: number): [Tree, Tree] {
  const both: [Tree, Tree] = [shortened(one), shortened(other)];
  if (one === other || both[0] !== both[1]) return both;
  for (let digits = 5; digits <= 17; digits++) {
    const [a, b] = [one, other].map((value) => Number(value.toPrecision(digits)));
    if (a !== b) return [a, b];
  }
  return [one, other];
}

/** What an equation says with a value filled in: −2 = 2. */
export function givesTex(tree: Tree, name: string, value: Tree): string | null {
  if (!isRelation(tree)) return null;
  const sides = parts(fill(tree, { [name]: value })).map((side) => evaluate(side));
  if (!sides.every(Number.isFinite)) return null;
  return writeTex([
    head(tree)!,
    ...(sides.length === 2 ? apart(sides[0], sides[1]) : sides.map(shortened)),
  ]);
}

const valuesTex = (values: Record<string, number>): string =>
  Object.entries(values)
    .map(([name, value]) => `${writeName(name)}=${writeTex(shortened(value))}`)
    .join(",\\;");

export type Wrong = Extract<Verdict, { is: "loses" | "adds" | "differs" | "resized" }>;

/** What is wrong with a line of someone's work. `before` is the tree of the line above. */
export function verdictWords(
  verdict: Wrong,
  line: number,
  before: Tree | null,
): ReactNode {
  const both = { line, before: line - 1 };
  if (verdict.is === "resized")
    return rich(
      "<0>Line {line} isn’t the same as line {before}.</0> The matrix in line {before} is <1>{one}</1> and the one in line {line} is <1>{other}</1>, in rows and columns.",
      [strong, tex],
      {
        ...both,
        one: verdict.before.join("\\times"),
        other: verdict.after.join("\\times"),
      },
    );
  if (verdict.is === "differs") {
    const [one, other] = apart(verdict.before, verdict.after).map((tree) =>
      writeTex(tree),
    );
    const numbers = { ...both, values: valuesTex(verdict.values), one, other };
    if (verdict.of === "slope")
      return rich(
        "<0>Line {line} isn’t the same as line {before}.</0> For <1>{values}</1>, the slope of line {before} is <1>{one}</1> and the slope of line {line} is <1>{other}</1>.",
        [strong, tex],
        numbers,
      );
    if (verdict.of) {
      const cell = { ...numbers, ...verdict.of };
      return Object.keys(verdict.values).length
        ? rich(
            "<0>Line {line} isn’t the same as line {before}.</0> For <1>{values}</1>, row {row}, column {column} is <1>{one}</1> in line {before} and <1>{other}</1> in line {line}.",
            [strong, tex],
            cell,
          )
        : rich(
            "<0>Line {line} isn’t the same as line {before}.</0> Row {row}, column {column} is <1>{one}</1> in line {before} and <1>{other}</1> in line {line}.",
            [strong, tex],
            cell,
          );
    }
    return Object.keys(verdict.values).length
      ? rich(
          "<0>Line {line} isn’t the same as line {before}.</0> For <1>{values}</1>, line {before} is <1>{one}</1> and line {line} is <1>{other}</1>.",
          [strong, tex],
          numbers,
        )
      : rich(
          "<0>Line {line} isn’t the same as line {before}.</0> Line {before} is <1>{one}</1> and line {line} is <1>{other}</1>.",
          [strong, tex],
          numbers,
        );
  }
  const value = writeTex(["Equal", verdict.name, verdict.value]);
  const loses = verdict.is === "loses";
  const gives = loses
    ? givesTex(verdict.tree, verdict.name, verdict.value)
    : before && givesTex(before, verdict.name, verdict.value);
  if (loses)
    return gives
      ? rich(
          "<0>Line {line} loses a solution.</0> <1>{value}</1> fits line {before}, but in line {line} it gives <1>{gives}</1>.",
          [strong, tex],
          { ...both, value, gives },
        )
      : rich(
          "<0>Line {line} loses a solution.</0> <1>{value}</1> fits line {before}, but not line {line}.",
          [strong, tex],
          { ...both, value },
        );
  return gives
    ? rich(
        "<0>Line {line} adds a solution.</0> <1>{value}</1> fits line {line}, but in line {before} it gives <1>{gives}</1>.",
        [strong, tex],
        { ...both, value, gives },
      )
    : rich(
        "<0>Line {line} adds a solution.</0> <1>{value}</1> fits line {line}, but not line {before}.",
        [strong, tex],
        { ...both, value },
      );
}

/** A push in the right direction, without the answer. */
export function hintWords(verdict: Wrong, line: number): ReactNode {
  if (verdict.is === "resized")
    return t(
      "A product has as many rows as the first matrix and as many columns as the second one.",
    );
  const of = verdict.is === "differs" ? verdict.of : null;
  if (of === "slope")
    return t(
      "Take the derivative of your answer. It has to be what is behind the integral sign.",
    );
  if (of)
    return t("Work out row {row}, column {column} again, one step at a time.", of);
  switch (verdict.slip) {
    case "other-root":
      return rich(
        "What is squared, or between bars, can be below 0 too: <0>u^2=9</0> gives <0>u=3</0> and <0>u=-3</0>.",
        [tex],
      );
    case "divided":
      return verdict.is === "differs"
        ? null
        : rich(
            "You divided by something that is 0 for <0>{value}</0>. Move everything to one side and factor instead.",
            [tex],
            { value: writeTex(["Equal", verdict.name, verdict.value]) },
          );
    case "squared":
      return t(
        "Squaring both sides can add solutions. Check each one at the end in line {line}.",
        { line: line - 1 },
      );
    case "sign":
      return t("A term that moves to the other side changes its sign.");
    case "turn":
      return rich(
        "When you multiply or divide by a number below 0, the sign turns around: <0><</0> becomes <0>></0>.",
        [tex],
      );
    case null:
      return verdict.is === "differs"
        ? t(
            "Fill in a number in both lines, one part at a time. Where the parts differ is where it went wrong.",
          )
        : t(
            "Go back to line {line} and make one change at a time, the same on both sides.",
            {
              line: line - 1,
            },
          );
  }
}
