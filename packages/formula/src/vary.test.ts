import { describe, expect, test } from "vitest";
import { sameAnswer, workOut, type Exercise } from "./mark.js";
import { variants, type Versions } from "./vary.js";

/** Milliseconds to look for them: enough while every package is tested at once. */
const BUSY = 100_000;

const fromsOf = ({ found }: Versions) => found.map(({ from }) => from);

const answerOf = (exercise: Exercise) => {
  const out = workOut(exercise);
  return out.is === "solved" ? out.answer : out.is;
};

describe("the same exercise with other numbers", () => {
  test.each<[string, Exercise]>([
    ["an equation", { from: "x^2-6x+5=0", goal: "solve", name: "x" }],
    ["a system", { from: "2x+y=7,\\;x-y=2", goal: "solve", name: "" }],
    ["a derivative", { from: "3x^2\\sin(4x)", goal: "derive", name: "x" }],
    ["an integral", { from: "\\int_0^2 3x^2\\,dx", goal: "calculate", name: "" }],
    // The engine can't work out all of these: some matrices have no inverse.
    [
      "an inverse matrix",
      {
        from: "\\begin{pmatrix}1&2\\\\3&5\\end{pmatrix}^{-1}",
        goal: "calculate",
        name: "",
      },
    ],
  ])("%s", { timeout: 120_000 }, (_, exercise) => {
    const own = fromsOf(variants(exercise, 5, 1, BUSY));
    expect(own).toHaveLength(5);
    const all = [exercise.from, ...own].map((from) => answerOf({ ...exercise, from }));
    expect(new Set(all).size).toBe(all.length);
  });

  test("keeps whole answers whole, and as many of them", { timeout: 120_000 }, () => {
    const exercise: Exercise = { from: "x^2-6x+5=0", goal: "solve", name: "x" };
    for (const from of fromsOf(variants(exercise, 6, 1, BUSY))) {
      expect(from).toMatch(/^x\^2-\d+x\+\d+=0$/);
      expect(answerOf({ ...exercise, from })).toMatch(/^x=-?\d+\s*\\lor\s*x=-?\d+$/);
    }
  });

  test("gives the same ones for the same seed", { timeout: 120_000 }, () => {
    const exercise: Exercise = { from: "3x+4=19", goal: "solve", name: "x" };
    expect(variants(exercise, 4, 7, BUSY)).toEqual(variants(exercise, 4, 7, BUSY));
  });

  test("finds the same ones in many short rounds", { timeout: 120_000 }, () => {
    const exercise: Exercise = { from: "x^2-6x+5=0", goal: "solve", name: "x" };
    let own = variants(exercise, 4, 1, -1);
    expect(own).toMatchObject({ tries: 1, done: false });
    while (!own.done) own = variants(exercise, 4, 1, -1, own);
    expect(own).toEqual(variants(exercise, 4, 1, BUSY));
  });

  test("has none for what has no numbers or no answer", () => {
    const none = { found: [], done: true };
    expect(variants({ from: "\\sin(x)", goal: "derive", name: "x" }, 4)).toMatchObject(
      none,
    );
    expect(variants({ from: "x+", goal: "solve", name: "x" }, 4)).toMatchObject(none);
  });
});

describe("whether two answers are the same", () => {
  test.each<[string, string, boolean | null]>([
    ["y=2x+1", "2x-y+1=0", true],
    ["y=2x+1", "2x+1=y", true],
    ["y=2x+1", "1+2x", true],
    ["2x+1", "y=2x+1", true],
    ["x=1\\lor x=5", "x=5\\lor x=1", true],
    ["E=mc^2", "m=\\frac{E}{c^2}", true],
    ["E=mc^2", "E=mc^3", false],
    ["F=ma", "a=\\frac{F}{m}", true],
    ["\\frac{x^3}{3}+C", "\\frac{1}{3}x^3+C", true],
    [
      "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}",
      "\\begin{pmatrix}1&2\\\\3&5\\end{pmatrix}",
      false,
    ],
    ["PV=nRT", "P=\\frac{nRT}{V}", true],
    ["T=2\\pi\\sqrt{\\frac{l}{g}}", "T^2=\\frac{4\\pi^2l}{g}", null],
    ["v=\\sqrt{2gh}", "v=\\sqrt{2ah}", null],
  ])("%s and %s", (right, given, same) => {
    expect(sameAnswer(right, given)).toBe(same);
  });
});
