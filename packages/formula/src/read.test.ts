import { describe, expect, it } from "vitest";
import { definitionIn, ReadError, readTex } from "./read.js";
import { readTree, type Tree } from "./tree.js";
import { writeTex } from "./write.js";
import { evaluate } from "./evaluate.js";

const problem = (tex: string) => {
  try {
    readTex(tex);
  } catch (error) {
    if (error instanceof ReadError) return error.problem;
    throw error;
  }
  return null;
};

describe("reading", () => {
  it.each<[string, Tree]>([
    ["2x", ["Multiply", 2, "x"]],
    ["\\frac{1}{2}", ["Divide", 1, 2]],
    ["a_1", "a_1"],
    ["P(1+r)^2", ["Multiply", "P", ["Power", ["Add", 1, "r"], 2]]],
    ["\\sin x(1-x)", ["Multiply", ["Sin", "x"], ["Add", 1, ["Negate", "x"]]]],
    [
      "\\sin^2 x\\left(1-x\\right)",
      ["Multiply", ["Power", ["Sin", "x"], 2], ["Add", 1, ["Negate", "x"]]],
    ],
    ["\\sin 2x", ["Sin", ["Multiply", 2, "x"]]],
  ])("%s", (tex, tree) => {
    expect(readTex(tex)).toEqual(tree);
  });

  it("says what is wrong", () => {
    expect(problem("x+")).toEqual({ why: "unfinished" });
    expect(problem("")).toEqual({ why: "empty" });
    expect(problem("0,5x")).toEqual({ why: "decimalComma" });
    expect(problem("f(x)=3+f(2)")).toMatchObject({ why: "unknownFunction", name: "f" });
    expect(problem("x".repeat(3000))).toEqual({ why: "tooLong" });
  });

  it("takes a decimal comma that is set right", () => {
    expect(readTex("0{,}5")).toBe(0.5);
  });

  it("finds what a line defines", () => {
    expect(definitionIn("T(t)=20+t")).toEqual({
      name: "T",
      takes: ["t"],
      body: "20+t",
    });
    expect(definitionIn("k=5")).toMatchObject({ name: "k", takes: [] });
    expect(definitionIn("x+1=5")).toBeNull();
  });

  it("takes the first form of a definition that is worked out further", () => {
    expect(definitionIn("g(z)=(z+1)^2=z^2+2z+1")).toEqual({
      name: "g",
      takes: ["z"],
      body: "(z+1)^2",
    });
    expect(definitionIn("a=b=c")).toBeNull();
  });

  it("knows an equation about sin or ln from a function of that name", () => {
    expect(definitionIn("\\sin\\left(x\\right)=\\frac12")).toBeNull();
    expect(definitionIn("\\arctan(x)=1")).toBeNull();
    expect(definitionIn("\\ln(x)=2")).toBeNull();
    expect(definitionIn("\\log_{2}(x)=3")).toBeNull();
    expect(definitionIn("\\theta(t)=2t")).toMatchObject({ name: "theta" });
  });
});

describe("writing", () => {
  it.each([
    "3x^{2}\\sin x",
    "\\frac{x+1}{x-1}",
    "\\sqrt{2}",
    "e^{-x^{2}}",
    "1-x^{2}",
    "\\int_{0}^{1} x^{2}\\,\\mathrm{d}x",
    "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}",
    "x^{2}+2x+1=0",
  ])("%s comes back as it was", (tex) => {
    expect(writeTex(readTex(tex))).toBe(tex);
  });

  it("reads back to the same value", () => {
    for (const tex of [
      "-(x-3)^2",
      "2^{-x}",
      "-\\frac{x}{2-x}",
      "(-2)^2",
      "x-(1-x)",
      "\\sin(x)^2\\cdot 3",
    ]) {
      const tree = readTex(tex);
      const again = readTex(writeTex(tree));
      for (const x of [0.3, 1.7, -2.2])
        expect(evaluate(again, { x })).toBeCloseTo(evaluate(tree, { x }), 10);
    }
  });
});

describe("trees from outside", () => {
  it("keeps what it knows and nothing else", () => {
    expect(readTree(["Add", "x", 1])).toEqual(["Add", "x", 1]);
    expect(readTree(["Assign", "x", 1])).toBeNull();
    expect(readTree(["Add", "__proto__", 1])).toBeNull();
    expect(readTree(["Add", { a: 1 }])).toBeNull();
    expect(readTree(NaN)).toBeNull();
    let deep: unknown = 1;
    for (let n = 0; n < 100; n++) deep = ["Negate", deep];
    expect(readTree(deep)).toBeNull();
  });
});
