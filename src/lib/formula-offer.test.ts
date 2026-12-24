import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { displayLike, equationAt, equationTex } from "./formula-offer";
import { findMathRegion, mathRegionsBefore } from "./math-region";

const regionIn = (doc: string) => findMathRegion(doc, Math.floor(doc.length / 2))!;
const tex = (doc: string) => equationTex(regionIn(doc));

describe("equationTex", () => {
  it("leaves out labels, comments and the environment", () => {
    expect(
      tex("\\begin{equation}\n  x^2 = 4 % half\n  \\label{eq:a}\n\\end{equation}"),
    ).toBe("x^2 = 4");
    expect(tex("$100\\% x = 4$")).toBe("100\\% x = 4");
  });

  it("makes a system of equations under each other", () => {
    expect(
      tex("\\begin{align}\n  x + y &= 3 \\\\[2pt]\n  x - y &= 1\n\\end{align}"),
    ).toBe("\\begin{cases}x + y = 3 \\\\ x - y = 1\\end{cases}");
    expect(tex("\\begin{cases} x = 1 \\\\ y = 2 \\end{cases}")).toBe(
      "\\begin{cases}x = 1 \\\\ y = 2\\end{cases}",
    );
  });

  it("goes on with a line that starts with its sign", () => {
    expect(tex("\\begin{align*} a &= b + c \\\\ &= 2c \\end{align*}")).toBe(
      "a = b + c = 2c",
    );
  });

  it("keeps the rows of a matrix", () => {
    const matrix = "\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}";
    expect(tex(`\\begin{align} A &= ${matrix} \\end{align}`)).toBe(`A = ${matrix}`);
  });
});

describe("displayLike", () => {
  it("numbers an answer only under a numbered equation", () => {
    expect(displayLike(regionIn("\\begin{equation}x=1\\end{equation}"), "x=1")).toBe(
      "\\begin{equation}\n  x=1\n\\end{equation}",
    );
    expect(displayLike(regionIn("\\begin{align}x=1\\end{align}"), "x=1")).toBe(
      "\\[\n  x=1\n\\]",
    );
    expect(displayLike(regionIn("$x=1$"), "x=1")).toBe("\\[\n  x=1\n\\]");
  });
});

describe("equationAt", () => {
  const view = (doc: string, readOnly = false) =>
    ({
      state: EditorState.create({ doc, extensions: EditorState.readOnly.of(readOnly) }),
    }) as unknown as EditorView;

  it("offers what there is something to work out in", () => {
    expect(equationAt(view("$x^2 = 4$"), 3)?.source).toBe("x^2 = 4");
    expect(equationAt(view("$t$"), 1)).toBeNull();
    expect(equationAt(view("text"), 1)).toBeNull();
    expect(equationAt(view("$x^2 = 4$", true), 3)).toBeNull();
  });
});

it("finds the math above a place, not the math in a comment", () => {
  const doc = "$a$ % $b$\n\\[ c \\] $d$ here";
  expect(mathRegionsBefore(doc, doc.indexOf("$d$")).map((one) => one.source)).toEqual([
    "a",
    " c ",
  ]);
});
