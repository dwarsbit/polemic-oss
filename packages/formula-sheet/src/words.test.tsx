import type { Rule, Verdict } from "@scholarkit/formula";
import { RULES } from "../../formula/src/steps";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { hintWords, stepWords, verdictWords, type Wrong } from "./words";

it.each(RULES)("has words for the step %s", (rule: Rule) => {
  const words = stepWords({ rule, tree: ["Equal", "x", 1], with: [2, "x", "x"] });
  const text = renderToStaticMarkup(<>{words}</>);
  expect(text.length).toBeGreaterThan(3);
  expect(text).not.toContain("undefined");
});

const differs: Extract<Verdict, { is: "differs" }> = {
  is: "differs",
  tree: 1,
  values: {},
  before: 3,
  after: 4,
  of: null,
  slip: null,
};
const wrong: [string, Wrong][] = [
  ["a number", differs],
  ["a place in a matrix", { ...differs, of: { row: 2, column: 1 } }],
  [
    "a place in a matrix with letters",
    { ...differs, of: { row: 2, column: 1 }, values: { a: 2 } },
  ],
  ["an integral", { ...differs, of: "slope", values: { x: 2 } }],
  ["the size of a matrix", { is: "resized", tree: 1, before: [2, 2], after: [2, 3] }],
];

it.each(wrong)("says what is wrong with %s, and has a hint", (_, verdict) => {
  for (const words of [verdictWords(verdict, 2, 1), hintWords(verdict, 2)]) {
    const text = renderToStaticMarkup(<>{words}</>);
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toMatch(/undefined|\{\w+\}/);
  }
});

it("shows enough digits to see that two numbers differ", () => {
  const text = renderToStaticMarkup(
    <>{verdictWords({ ...differs, before: 1_000_001, after: 1_000_000 }, 2, 1)}</>,
  );
  expect(text).toMatch(/1.?000.?001|1000001|1\{,\}000/);
});
