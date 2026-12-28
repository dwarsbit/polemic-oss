import { describe, expect, it } from "vitest";
import { markWork, sameAnswer, startTex, workOut, type Exercise } from "./mark.js";

const solve = (from: string, name = "x"): Exercise => ({ from, goal: "solve", name });
const work = (from: string, goal: Exercise["goal"], name = ""): Exercise => ({
  from,
  goal,
  name,
});

/** A letter for each line, and how it ends: + right, n noted, ? unknown, u unread, x wrong. */
const marks = (exercise: Exercise, answer: string, ...lines: string[]) => {
  const marked = markWork(exercise, answer, lines);
  const row = marked.lines.map((one) =>
    one.is === "wrong"
      ? `x:${one.why}`
      : { right: "+", noted: "n", unknown: "?", unread: "u", empty: "-" }[one.is],
  );
  const end = marked.unfinished
    ? "unfinished"
    : { true: "reached", false: "not reached", null: "unknown" }[
        String(marked.reached)
      ];
  return `${row.join(" ")} | ${end}`;
};

type Case = [exercise: Exercise, answer: string, lines: string[]];

const RIGHT: Case[] = [
  [
    solve("x^2-6x+5=0"),
    "x=1\\lor x=5",
    ["(x-3)^2=4", "x-3=2\\lor x-3=-2", "x=5\\lor x=1"],
  ],
  [solve("x^2-6x+5=0"), "x=1\\lor x=5", ["(x-3)^2=4", "x-3=\\pm 2", "x=3\\pm 2"]],
  [solve("x^2-6x+5=0"), "x=1\\lor x=5", ["(x-1)(x-5)=0", "x_1=1, x_2=5"]],
  [
    solve("x^2-6x+5=0"),
    "x=1\\lor x=5",
    ["D=36-20=16", "x=\\frac{6\\pm\\sqrt{D}}{2}", "x=5\\text{ of }x=1"],
  ],
  [
    solve("x^2-6x+5=0"),
    "x=1\\lor x=5",
    [
      "a=1,b=-6,c=5",
      "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}",
      "x=\\frac{6\\pm 4}{2}",
      "x=5\\lor x=1",
    ],
  ],
  // An answer that comes in on the way and goes again.
  [
    solve("\\sqrt{x+3}=x-3"),
    "x=6",
    ["x+3=x^2-6x+9", "x^2-7x+6=0", "x=1\\lor x=6", "x=6"],
  ],
  [
    solve("\\ln(x)+\\ln(x-1)=\\ln(2)"),
    "x=2",
    ["\\ln(x(x-1))=\\ln 2", "x^2-x-2=0", "x=2"],
  ],
  [
    solve("\\frac{x^2}{x-1}=\\frac{1}{x-1}"),
    "x=-1",
    ["x^2=1", "x=1\\lor x=-1", "x=-1"],
  ],
  [
    solve("e^{2x}-3e^x+2=0"),
    "x=0\\lor x=\\ln 2",
    ["u=e^x", "u^2-3u+2=0", "u=1\\lor u=2", "e^x=1\\lor e^x=2", "x=0\\lor x=\\ln 2"],
  ],
  [solve("3x+2=11"), "x=3", ["3x=9", "x=\\frac{9}{3}=3"]],
  [solve("2x+3>7"), "x>2", ["2x>4", "x>2"]],
  [solve("-2x>4"), "x<-2", ["x<-2"]],
  [solve("\\begin{cases}2x+3y=7\\\\x-y=1\\end{cases}", ""), "x=2,y=1", ["x=2,y=1"]],
  // Letters: what is a length or a time is never below 0.
  [
    solve("T=2\\pi\\sqrt{\\frac{l}{g}}", "g"),
    "g=\\frac{4\\pi^2l}{T^2}",
    [
      "\\frac{T}{2\\pi}=\\sqrt{\\frac{l}{g}}",
      "\\frac{T^2}{4\\pi^2}=\\frac{l}{g}",
      "g=\\frac{4\\pi^2l}{T^2}",
    ],
  ],
  [
    solve("E=\\frac12mv^2", "v"),
    "v=\\sqrt{\\frac{2E}{m}}",
    ["v^2=\\frac{2E}{m}", "v=\\sqrt{\\frac{2E}{m}}"],
  ],
  [solve("ax+b=c"), "x=\\frac{c-b}{a}", ["ax=c-b", "x=\\frac{c-b}{a}"]],
  // The derivative inside an equation.
  [
    solve("\\frac{d}{dQ}\\left(60Q-\\frac{Q^2}{2}-100\\right)=0", "Q"),
    "Q=60",
    ["60-Q=0", "Q=60"],
  ],
  [
    { ...solve("W'=0", "Q"), known: ["W=60Q-\\frac{Q^2}{2}-100"] },
    "Q=60",
    ["W'=60-Q", "60-Q=0", "Q=60"],
  ],
  [
    { ...solve("f'(x)=0"), known: ["f(x)=x^3-3x"] },
    "x=1\\lor x=-1",
    ["3x^2-3=0", "x^2=1", "x=\\pm 1"],
  ],
  // Values.
  [
    work("x^2\\sin(x)", "derive", "x"),
    "2x\\sin x+x^2\\cos x",
    ["\\sin x\\frac{d}{dx}x^2+x^2\\frac{d}{dx}\\sin x", "2x\\sin x+x^2\\cos x"],
  ],
  [
    work("f(x)=x^2e^x", "derive", "x"),
    "2xe^x+x^2e^x",
    ["f'(x)=2xe^x+x^2e^x", "f'(x)=xe^x(2+x)"],
  ],
  [work("x^2e^x", "derive", "x"), "2xe^x+x^2e^x", ["y'=2xe^x+x^2e^x", "=(x^2+2x)e^x"]],
  [work("x^2+3x", "derive", "x"), "2x+3", ["\\frac{d}{dx}x^2+\\frac{d}{dx}3x", "2x+3"]],
  [work("xe^x", "integrate", "x"), "xe^x-e^x+C", ["xe^x-\\int e^xdx", "xe^x-e^x+C"]],
  [
    work("2xe^{x^2}", "integrate", "x"),
    "e^{x^2}+C",
    ["u=x^2", "du=2x\\,dx", "\\int e^u\\,du", "e^u+C", "e^{x^2}+C"],
  ],
  [
    work("\\int_0^1x^2dx", "calculate"),
    "\\frac13",
    ["\\left[\\frac{x^3}{3}\\right]_0^1", "\\frac13-0", "\\frac13"],
  ],
  [
    work("x^4-1", "factor"),
    "(x-1)(x+1)(x^2+1)",
    ["(x^2-1)(x^2+1)", "(x-1)(x+1)(x^2+1)"],
  ],
  [
    work("(a+b)^2", "expand"),
    "a^2+2ab+b^2",
    ["(a+b)(a+b)", "a^2+ab+ab+b^2", "a^2+2ab+b^2"],
  ],
  [work("\\sqrt8+\\sqrt2", "simplify"), "3\\sqrt2", ["2\\sqrt2+\\sqrt2", "3\\sqrt2"]],
  [
    work(
      "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}\\begin{pmatrix}0&1\\\\1&0\\end{pmatrix}",
      "calculate",
    ),
    "\\begin{pmatrix}2&1\\\\4&3\\end{pmatrix}",
    ["\\begin{pmatrix}2&1\\\\4&3\\end{pmatrix}"],
  ],
];

describe("a right solution", () => {
  // The slowest takes a second, and several times that while every package is tested at once.
  it.each(RIGHT)(
    "%j",
    (exercise, answer, lines) => {
      expect(marks(exercise, answer, ...lines)).toMatch(/^[+n](?: [+n])* \| reached$/);
    },
    30_000,
  );
});

const quadratic = solve("x^2-6x+5=0");
const both = "x=1\\lor x=5";

describe("a solution with a mistake", () => {
  it.each<[Exercise, string, string[], string]>([
    [quadratic, both, ["(x-3)^2=4", "x-3=2", "x=5"], "+ x:loses + | not reached"],
    [quadratic, both, ["(x-3)^2=4", "x-3=2", "x=5\\lor x=1"], "+ x:loses + | reached"],
    [solve("x^2=x"), "x=0\\lor x=1", ["x=1"], "x:loses | not reached"],
    [solve("x+3=5"), "x=2", ["x=5+3", "x=8"], "x:loses + | not reached"],
    // It was let in on the way, and has to go before the end.
    [
      solve("\\sqrt{x+3}=x-3"),
      "x=6",
      ["x+3=(x-3)^2", "x^2-7x+6=0", "x=1\\lor x=6"],
      "+ + x:extra | not reached",
    ],
    [
      solve("\\sqrt{x+3}=x-3"),
      "x=6",
      ["x+3=(x-3)^2", "x^2-7x+6=0", "x=1"],
      "+ + x:loses | not reached",
    ],
    [
      solve("\\sqrt{2x}=x"),
      "x=0\\lor x=2",
      ["2x=x^2", "x=2"],
      "+ x:loses | not reached",
    ],
    [
      solve("x^2=4"),
      "x=2\\lor x=-2",
      ["x=2\\lor x=-2\\lor x=3"],
      "x:extra | not reached",
    ],
    [solve("-2x>4"), "x<-2", ["x>-2"], "x:loses | not reached"],
    [quadratic, both, ["D=36-20=15"], "x:differs | not reached"],
    [
      work("x^2\\sin(x)", "derive", "x"),
      "2x\\sin x+x^2\\cos x",
      ["2x\\cos x"],
      "x:differs | not reached",
    ],
    [work("x^2", "derive", "x"), "2x", ["y'=2x+1"], "x:differs | not reached"],
    [
      { ...solve("W'=0", "Q"), known: ["W=60Q-\\frac{Q^2}{2}"] },
      "Q=60",
      ["W'=60-2Q", "Q=30"],
      "x:differs x:loses | not reached",
    ],
    [
      work("\\int_0^1x^2dx", "calculate"),
      "\\frac13",
      ["\\left[\\frac{x^3}{2}\\right]_0^1", "\\frac12"],
      "x:differs + | not reached",
    ],
    [
      work("xe^x", "integrate", "x"),
      "xe^x-e^x+C",
      ["xe^x+e^x+C"],
      "x:differs | not reached",
    ],
  ])("%j %s %j", (exercise, answer, lines, expected) => {
    expect(marks(exercise, answer, ...lines)).toBe(expected);
  });

  it("says which answer is missing, and how many there are", () => {
    const marked = markWork(quadratic, both, ["(x-3)^2=4", "x-3=2", "x=5"]);
    expect(marked.found).toEqual({ right: 1, of: 2 });
    expect(marked.lines[1]).toEqual({
      is: "wrong",
      why: "loses",
      value: "x=1",
      slip: "other-root",
      from: 0,
    });
  });
});

it("doesn't judge a formula with letters that nothing says the meaning of", () => {
  const lines = ["D=b^2-4ac=36-20=16", "x=\\frac{-b\\pm\\sqrt{D}}{2a}", "x=5\\lor x=1"];
  expect(marks(quadratic, both, ...lines)).toBe("n ? + | reached");
});

describe("a solution that isn't done", () => {
  it.each<[Exercise, string, string[], string]>([
    [quadratic, both, ["(x-3)^2=4"], "+ | unfinished"],
    [work("x^2+3x", "derive", "x"), "2x+3", ["\\frac{d}{dx}(x^2)+3"], "+ | unfinished"],
    [
      work("x^4-1", "factor"),
      "(x-1)(x+1)(x^2+1)",
      ["(x^2-1)(x^2+1)"],
      "+ | unfinished",
    ],
    [work("(x+1)^2", "expand"), "x^2+2x+1", ["(x+1)(x+1)"], "+ | unfinished"],
    [quadratic, both, [], " | not reached"],
    [quadratic, both, ["x+"], "u | not reached"],
  ])("%j %s %j", (exercise, answer, lines, expected) => {
    expect(marks(exercise, answer, ...lines)).toBe(expected);
  });
});

it("says when the + C is missing", () => {
  const integral = work("2x", "integrate", "x");
  expect(markWork(integral, "x^2+C", ["x^2"])).toMatchObject({
    reached: true,
    noConstant: true,
  });
  expect(markWork(integral, "x^2+C", ["x^2+c"]).noConstant).toBe(false);
});

describe("working an exercise out", () => {
  it.each<[Exercise, string]>([
    [quadratic, "x=1\\lor x=5"],
    [work("x^2e^x", "derive", "x"), "e^{x}\\left(x^{2}+2x\\right)"],
    [work("xe^x", "integrate", "x"), "xe^{x}-e^{x}+C"],
    [
      work("x^4-1", "factor"),
      "\\left(x-1\\right)\\left(x+1\\right)\\left(x^{2}+1\\right)",
    ],
  ])("%j", (exercise, answer) => {
    const out = workOut(exercise);
    if (out.is !== "solved") throw new Error(out.is);
    expect(sameAnswer(answer, out.answer)).toBe(true);
    expect(out.way.at(-1)).toBe(out.answer);
    expect(marks(exercise, out.answer, ...out.way)).toMatch(/reached$/);
  });

  it("shows what the first line is", () => {
    expect(startTex(work("x^2e^x", "derive", "x"))).toBe(
      "\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^2e^x\\right)",
    );
  });

  it("solves an equation of the first degree the way it is taught", () => {
    const way = (from: string) => {
      const out = workOut(solve(from));
      return out.is === "solved"
        ? out.way.map((one) => one.replace(/\s+/g, ""))
        : out.is;
    };
    expect(way("3(x-2)=x+8")).toEqual(["3x-6=x+8", "2x=14", "x=7"]);
    expect(way("2x+5=13")).toEqual(["2x=8", "x=4"]);
    expect(way("5-2x=3x")).toEqual(["5x=5", "x=1"]);
    expect(way("2(x-8)=x+5")).toEqual(["2x-16=x+5", "x=21"]);
    expect(way("x=4+3")).toEqual(["x=7"]);
  });

  it("says what can't be a question", () => {
    expect(workOut(solve("x+")).is).toBe("unread");
    expect(workOut(solve("x^2")).is).toBe("misfit");
    expect(workOut(solve("x=x+1")).is).toBe("empty");
    expect(workOut(work("x=1", "derive", "x")).is).toBe("misfit");
  });
});

describe("one answer", () => {
  it.each<[string, string, boolean | null]>([
    ["x=1\\lor x=5", "x=5, x=1", true],
    ["x=1\\lor x=5", "x=5", false],
    ["x>2", "2<x", true],
    ["x>2", "x\\ge 2", false],
    ["2x", "y=2x", true],
    ["\\begin{pmatrix}1&2\\end{pmatrix}", "\\begin{pmatrix}1&3\\end{pmatrix}", false],
    ["\\int_0^1x^2dx", "\\frac13", true],
    ["x+1", "x+", null],
  ])("%s, %s", (right, given, same) => {
    expect(sameAnswer(right, given)).toBe(same);
  });
});
