import { describe, expect, it } from "vitest";
import { JOBS } from "./jobs.js";
import { taskOf } from "./problems.test";
import { readTex } from "./read.js";
import { stepsHere } from "./steps.js";
import type { Tree } from "./tree.js";
import { answerHere } from "./work.js";
import { writeTex } from "./write.js";

const steps = (tex: string, ask: string | null = null) => {
  const task = taskOf(tex, ask);
  return stepsHere(task, answerHere(task)!)?.map(
    ({ tree, rule, with: over }) =>
      `${writeTex(tree)} (${[rule, ...over.map(writeTex)].join(" ")})`,
  );
};

describe("steps", () => {
  it("checks the roots of an equation with a root", () => {
    expect(steps("\\sqrt{x+3}=x-3", "solve x")).toMatchInlineSnapshot(`
      [
        "\\sqrt{x+3}-x+3=0 (move-terms)",
        "-x^{2}+7x-6=0 (square-both-sides)",
        "-\\left(x-1\\right)\\left(x-6\\right)=0 (factor)",
        "x=1 \\lor x=6 (one-is-zero)",
        "x=6 (check x=1)",
      ]
    `);
    const task = taskOf("\\sqrt{x+3}=x-3", "solve x");
    expect(stepsHere(task, answerHere(task)!)!.at(-1)!.gives).toEqual([
      ["Equal", 2, -2],
    ]);
  });

  it("undoes an equation from the outside in", () => {
    expect(steps("20+70e^{-5x}=65", "solve x")).toMatchInlineSnapshot(`
      [
        "70e^{-5x}=45 (subtract 20)",
        "e^{-5x}=\\frac{9}{14} (divide 70)",
        "-5x=\\ln\\left(\\frac{9}{14}\\right) (logarithm)",
        "x=\\frac{\\ln\\left(\\frac{14}{9}\\right)}{5} (divide -5)",
      ]
    `);
    expect(steps("\\frac{x}{3}-1=4", "solve x")).toMatchInlineSnapshot(`
      [
        "\\frac{x}{3}=5 (add 1)",
        "x=15 (multiply 3)",
      ]
    `);
  });

  it("says what u stands for", () => {
    expect(steps("e^{2x}-3e^x+2=0", "solve x")).toMatchInlineSnapshot(`
      [
        "u=e^{x} (substitute)",
        "u^{2}-3u+2=0 (substituted)",
        "u=1 \\lor u=2 (solve-substituted u)",
        "x=0 \\lor x=\\ln 2 (back-substitute)",
      ]
    `);
  });

  it("names the rules of a derivative", () => {
    expect(steps("x^2\\sin(x)", "derive x")).toMatchInlineSnapshot(`
      [
        "x^{2}\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(\\sin x\\right)+\\left(\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^{2}\\right)\\right)\\sin x (product-rule)",
        "x^{2}\\cos x+\\left(\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^{2}\\right)\\right)\\sin x (known-derivative)",
        "x^{2}\\cos x+2x\\sin x (power-rule)",
      ]
    `);
    expect(steps("3x^2+2x-1", "derive x")).toMatchInlineSnapshot(`
      [
        "\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(2x\\right)+\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(3x^{2}\\right) (sum-rule)",
        "3\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^{2}\\right)+\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(2x\\right) (constant-multiple)",
        "6x+\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(2x\\right) (power-rule)",
        "6x+2 (constant-multiple)",
      ]
    `);
  });

  it("goes from one side to the other", () => {
    expect(steps("\\frac{\\sin(x)}{1+\\cos(x)}=\\frac{1-\\cos(x)}{\\sin(x)}", "equal"))
      .toMatchInlineSnapshot(`
      [
        "\\frac{\\sin x}{1+\\cos x} (start)",
        "\\frac{\\left(1-\\cos x\\right)\\sin x}{\\left(\\cos x+1\\right)\\left(1-\\cos x\\right)} (times-top-and-bottom 1-\\cos x)",
        "\\frac{\\left(1-\\cos x\\right)\\sin x}{1-\\cos^{2} x} (expand)",
        "\\frac{\\left(1-\\cos x\\right)\\sin x}{\\sin^{2} x} (pythagoras)",
        "\\frac{1-\\cos x}{\\sin x} (cancel \\sin x)",
      ]
    `);
  });
});

describe("steps from the server", () => {
  const task = taskOf("x e^x", "integrate x");
  const answer = answerHere(task)!;
  const byParts: Tree = [
    "Add",
    readTex("x e^x"),
    ["Negate", ["Integrate", ["Power", "ExponentialE", "x"], "x"]],
  ];

  it("are shown when each of them holds", () => {
    const steps = [
      { tree: byParts, rule: "integral-by-parts" as const, with: [] },
      { tree: readTex("x e^x-e^x"), rule: "integral-known" as const, with: [] },
    ];
    expect(JOBS.stepsFrom(task, answer, { steps })).toEqual(steps);
  });

  it("are dropped when one doesn't", () => {
    const steps = [
      { tree: readTex("x e^x"), rule: "integral-by-parts" as const, with: [] },
      { tree: readTex("x e^x-e^x"), rule: "integral-known" as const, with: [] },
    ];
    expect(JOBS.stepsFrom(task, answer, { steps })).toBeNull();
  });
});
