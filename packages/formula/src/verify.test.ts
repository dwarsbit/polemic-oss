import { describe, expect, it } from "vitest";
import { EMPTY } from "./scope.js";
import { checkLines } from "./verify.js";
import { writeTex } from "./write.js";

/** One word for each line, with what went wrong. */
const check = (...lines: string[]) =>
  checkLines(lines, EMPTY)
    .slice(1)
    .map((one) =>
      one.is === "loses" || one.is === "adds"
        ? `${one.is} ${writeTex(one.value)}${one.slip ? ` ${one.slip}` : ""}`
        : one.is === "right" && one.rounded
          ? "rounded"
          : one.is === "differs" || one.is === "resized"
            ? `${one.before} is not ${one.after}`
            : one.is,
    );

describe("check my steps", () => {
  it("finds a lost root", () => {
    expect(check("x^2-6x+5=0", "(x-3)^2-4=0", "(x-3)^2=4", "x-3=2", "x=5")).toEqual([
      "right",
      "right",
      "loses 1 other-root",
      "right",
    ]);
  });

  it("finds a division by something that can be 0", () => {
    expect(check("x^2=x", "x=1")).toEqual(["loses 0 divided"]);
  });

  it("finds what squaring let in", () => {
    expect(
      check("\\sqrt{x+3}=x-3", "x+3=(x-3)^2", "x^2-7x+6=0", "x=1\\lor x=6"),
    ).toEqual(["adds 1 squared", "right", "right"]);
  });

  it("finds a term that kept its sign", () => {
    expect(check("x+3=5", "x=5+3")).toEqual(["loses 2 sign"]);
  });

  it("finds an inequality that should have turned", () => {
    expect(check("-2x>4", "x>-2")[0]).toMatch(/turn$/);
    expect(check("2x+3>7", "2x>4", "x>2")).toEqual(["right", "right"]);
  });

  it("compares formulas and numbers", () => {
    expect(check("(x+1)^2", "=x^2+2x+1")).toEqual(["right"]);
    expect(check("(x+1)^2", "=x^2+1")[0]).toMatch(/is not/);
    expect(check("\\sqrt2", "1.41")).toEqual(["rounded"]);
  });

  it("follows an integral", () => {
    expect(
      check("\\int x e^x dx", "xe^x-\\int e^x dx", "xe^x-e^x+C", "xe^x+C").map(
        (one) => one.split(" ")[0],
      ),
    ).toEqual(["right", "right", expect.not.stringMatching("right")]);
  });

  it("works with letters", () => {
    expect(check("ax+b=c", "ax=c-b", "x=\\frac{c-b}{a}")).toEqual(["right", "right"]);
  });
});

const matrix = (rows: string) => `\\begin{pmatrix}${rows}\\end{pmatrix}`;
const system = (rows: string) => `\\begin{cases}${rows}\\end{cases}`;

describe("a line that says the same", () => {
  it.each([
    ["1000\\cdot 1001", "1001000"],
    ["300!", "300\\cdot 299!"],
    ["0.1+0.2", "0.3"],
    ["6.63\\cdot 10^{-34}\\cdot 2", "1.326\\cdot 10^{-33}"],
    ["\\sqrt8", "2\\sqrt2"],
    ["\\frac13", "0.333"],
    ["\\sqrt{x^2}", "|x|"],
    ["e^{x+y}", "e^x e^y"],
    ["x^{40}-1", "(x^{20}-1)(x^{20}+1)"],
    ["\\frac{x^2-1}{x-1}", "x+1"],
    // Areas, sums, limits and slopes.
    ["\\int_{-10}^{10} x^3 dx", "0"],
    ["\\int_{-\\infty}^\\infty e^{-x^2} dx", "\\sqrt\\pi"],
    ["\\sum_{n=1}^{100} n", "5050"],
    ["\\sum_{n=1}^{m} n", "\\frac{m(m+1)}2"],
    ["\\sum_{n=1}^\\infty \\frac1{n^2}", "\\frac{\\pi^2}6"],
    ["\\lim_{x\\to 2} x^2", "4"],
    ["\\lim_{x\\to 0}\\frac{1-\\cos x}{x^2}", "\\frac12"],
    ["\\lim_{x\\to\\infty}\\frac1{\\sqrt x}", "0"],
    ["\\lim_{x\\to\\infty}\\frac{x^2}{e^x}", "0"],
    ["\\lim_{x\\to 0}\\frac1{x^2}", "\\infty"],
    ["\\frac{d}{dx} x^3", "3x^2"],
    // + c is + C.
    ["\\frac{x^2}2+C", "\\frac{x^2}2+c"],
    ["y=x^2+c", "y=x^2+C"],
    ["\\int x dx", "\\frac{x^2}2+c"],
    ["\\int \\frac1{2x} dx", "\\frac12\\ln(2x)+C"],
    // Matrices, some of them rounded.
    [matrix("1&2\\\\3&4"), matrix("1&2\\\\3&4")],
    [`${matrix("1&2\\\\3&4")}^{-1}`, matrix("-2&1\\\\1.5&-0.5")],
    [`${matrix("1&0\\\\0&3")}^{-1}`, matrix("1&0\\\\0&0.33")],
    // Solutions.
    ["x=2,x=3", "x=3,x=2"],
    ["x^2=2", "x=1.41\\lor x=-1.41"],
    ["(x-\\sqrt2)^2=0", "x=\\sqrt2"],
    ["\\sin x=0", "x=k\\pi"],
    ["\\sin x=\\frac12", "x=\\frac\\pi6+2k\\pi\\lor x=\\frac{5\\pi}6+2k\\pi"],
    ["e^x=x+2", "x=\\ln(x+2)"],
    ["x^2+1=0", "2x^2+2=0"],
    ["x^2<4", "-2<x<2"],
    ["2<x<2.001", "2.001>x>2"],
    [system("2x+3y=7\\\\x-y=1"), "x=2,y=1"],
    [system("3x+3y=1\\\\x-y=0"), "x=0.167,y=0.167"],
  ])("%s, %s", (a, b) => {
    expect(check(a, b)[0]).toMatch(/^(?:right|rounded)$/);
  });
});

describe("a line that says something else", () => {
  it.each([
    ["300!", "1"],
    ["2^{100}", "2^{100}+1"],
    ["1000001", "1000000"],
    ["1000\\cdot 1001", "1001001"],
    ["10^{-9}", "0"],
    ["6.63\\cdot 10^{-34}", "6.7\\cdot 10^{-34}"],
    ["x+10^{-9}", "x"],
    ["10^{20}x", "(10^{20}+1)x"],
    ["\\frac13", "0.334"],
    ["|x+10|", "x+10"],
    ["\\sum_{n=1}^{100} n", "5051"],
    ["\\int_0^1 10^{-9} dx", "0"],
    ["\\frac{d}{dx}(10^{-9}x)", "0"],
    ["mC^2", "mc^2"],
    ["\\frac{x^2}2+C", "\\frac{x^2}3+c"],
    ["\\int x dx", "\\frac{x^2}2+Cx"],
    ["xe^x-\\int e^x dx", "xe^x+e^x+C"],
    [matrix("a&b"), matrix("b&a")],
    ["x=10^8", "x=10^8+1"],
    ["x=10^{-9}", "x=2\\cdot 10^{-9}"],
    ["x=2", "x=2\\lor x=300"],
    ["x=2,x=3", "x=2"],
    ["\\sin x=0", "x=2k\\pi"],
    ["\\cos x=1", "x=k\\pi"],
    ["x>2", "x\\ge 2"],
    ["x>2", "x>2\\land x<1000"],
    ["2<x<2.001", "2<x<2.002"],
    ["x=2,y=1", "x=3,y=1"],
    [system("2x+3y=7\\\\x-y=1"), "x=1,y=2"],
    [system("x^2+y^2=25\\\\y=x+1"), "x=3,y=4"],
  ])("%s, %s", (a, b) => {
    expect(check(a, b)[0]).toMatch(/is not|loses|adds/);
  });
});

describe("a line that nobody can check", () => {
  it.each([
    // Too large to work out.
    ["170000!", "1"],
    ["170000!", "180000!"],
    ["170000!", "\\infty"],
    ["\\frac1{170000!}", "0"],
    ["e^{-1000}", "0"],
    ["x", "9^{9^{9^9}}"],
    ["x=9^{9^{9^9}}", "x=1"],
    ["x=1", "x=9^{9^{9^9}}"],
    // More digits than a number holds.
    ["100000000000000000001", "100000000000000000002"],
    // These have no value, though the numbers seem to settle.
    ["\\int_{-1}^1 \\frac1x dx", "0"],
    ["\\int_0^1 \\ln(-1) dx", "0"],
    ["\\int_0^1 170000! dx", "0"],
    ["\\sum_{n=0}^\\infty (-1)^n", "1"],
    // They only meet at 1 and −1.
    ["\\sqrt{1-x^2}", "\\sqrt{x^2-1}"],
    // C stands for one number here.
    ["Cx+C", "Cx+c"],
  ])("%s, %s", (a, b) => {
    expect(check(a, b)[0]).not.toMatch(/right|rounded/);
  });
});

describe("where it is wrong", () => {
  const last = (...lines: string[]) => checkLines(lines, EMPTY)[1];

  it("compares integrals by their slopes, and leaves the + c out", () => {
    expect(last("\\int 2x dx", "x^3+c")).toMatchObject({
      is: "differs",
      of: "slope",
      values: { x: 1 },
    });
  });

  it("names the row and the column", () => {
    expect(last(matrix("1&2\\\\3&4"), matrix("1&2\\\\4&3"))).toMatchObject({
      is: "differs",
      of: { row: 2, column: 1 },
      before: 3,
      after: 4,
    });
  });

  it("names the sizes", () => {
    expect(last(matrix("1&2\\\\3&4"), matrix("1&2"))).toMatchObject({
      is: "resized",
      before: [2, 2],
      after: [1, 2],
    });
  });
});
