import { lookOf } from "@scholarkit/plots";
import { describe, expect, it } from "vitest";
import { readCurve } from "./curve.js";
import { plotTex } from "./latex.js";
import { chosen, readLine } from "./line.js";
import { extraOf, plotBlock } from "./model.js";
import { readSheet } from "./open.js";
import { namesIn, picture } from "./plot.js";
import { definitionIn, readTex } from "./read.js";
import { slidersOf } from "./runs.js";
import { EMPTY, type Scope } from "./scope.js";
import { writeTex } from "./write.js";

const size = { width: 720, height: 280 };
const drawAll = (all: string[], change = {}, scope: Scope = EMPTY) => {
  const block = { ...plotBlock(all), ...change };
  const curves = all.map((tex) => readCurve(tex, scope));
  return { block, curves, own: picture(block, { curves, marks: [] }, size) };
};
const draw = (tex: string) => drawAll([tex]).own;
const pieces = "\\begin{cases}x^2&x<1\\\\4-x&x\\ge1\\end{cases}";

describe("an equation in x and y", () => {
  it("is drawn round", () => {
    const { lines, toX, toY, equal, x } = draw("x^2+y^2=4");
    expect(equal).toBe(true);
    expect(lines[0].pieces).toHaveLength(1);
    for (const at of lines[0].pieces[0])
      expect(Math.hypot(at.x - toX(0), at.y - toY(0))).toBeCloseTo(toX(2) - toX(0), 0);
    expect(toX(1) - toX(0)).toBeCloseTo(toY(0) - toY(1), 6);
    expect(x.to).toBeGreaterThan(4);
    expect(x.to).toBeLessThan(9);
  });

  it("is found whatever its size, and stays round beside labels", () => {
    for (const size of [0.02, 0.5, 13, 300]) {
      const { own } = drawAll([`x^2+y^2=${size ** 2}`], {
        x: { range: null, label: "x (m)" },
        y: { range: null, label: "y (m)" },
      });
      expect(own.y.to / size).toBeGreaterThan(1);
      expect(own.y.to / size).toBeLessThan(1.4);
      expect(own.toX(size) - own.toX(0)).toBeCloseTo(own.toY(0) - own.toY(size), 6);
    }
    const { x, y } = draw("(x-50)^2+(y-40)^2=25");
    expect(x.from).toBeGreaterThan(30);
    expect(y.from).toBeGreaterThan(30);
  });

  it("shows what lies near 0 of one that goes on", () => {
    for (const tex of ["x+y=5", "xy=100", "x^2-y^2=1", "y^2=x^3-x", "x^3+y^3=3.6xy"])
      expect(draw(tex).lines[0].pieces.length, tex).toBeGreaterThan(0);
  });

  it("is told from a function", () => {
    const kind = (tex: string) => readCurve(tex, EMPTY).kind;
    expect(kind("y=2x")).toBe("curve");
    expect(kind("2y=4x")).toBe("implicit");
    expect(kind("y=x^2+y^2")).toBe("implicit");
    expect(kind("x^2=4")).toBe("implicit");
    expect(kind("a^2=4")).toBe("problem");
    expect(kind("x^2+y^2=4=z")).toBe("problem");
    const { block, curves } = drawAll(["x^2+y^2=r^2"]);
    expect(slidersOf(block, curves).map(({ name }) => name)).toEqual(["r"]);
    // An x found above doesn't take the place of the axis.
    const above: Scope = {
      functions: {},
      values: {
        x: { tree: 3, line: 1, written: true },
        r: { tree: 2, line: 2, written: true },
      },
    };
    expect(readCurve("x^2+y^2=r^2", above)).toMatchObject({
      kind: "implicit",
      free: [],
    });
  });
});

describe("a path", () => {
  it("goes once around by itself", () => {
    const { own, block, curves } = drawAll(["(4\\sin(3t),2.2\\sin(2t))"]);
    expect(curves[0]).toMatchObject({ kind: "path", by: "t", free: [] });
    const [piece] = own.lines[0].pieces;
    expect(piece[0].x).toBeCloseTo(piece.at(-1)!.x, 6);
    expect(Math.max(...piece.map((at) => at.x))).toBeCloseTo(own.toX(4), 1);
    expect(own.equal).toBe(true);
    expect(slidersOf(block, curves)).toEqual([]);
  });

  it("starts and ends where someone says", () => {
    const { own } = drawAll(["\\left(\\cos t,\\ \\sin t\\right)"], {
      extras: [{ range: [0, Math.PI] }],
    });
    const piece = own.lines[0].pieces[0];
    expect(piece.at(-1)!.x).toBeCloseTo(own.toX(-1), 6);
    expect(Math.max(...piece.map(({ y }) => y))).toBeCloseTo(own.toY(0), 6);
    // Far higher than wide: the axes count for themselves.
    expect(draw("(t,t^2)").equal).toBe(false);
  });

  it("without a name that runs is a point", () => {
    const { own, block, curves } = drawAll(["x^2", "(1,1)"]);
    expect(own.dots).toEqual([
      { color: 1, at: { x: own.toX(1), y: own.toY(1) }, open: false },
    ]);
    expect(namesIn(own, block, { curves, marks: [] }).map(({ sign }) => sign)).toEqual([
      "line",
      "dot",
    ]);
    expect(readCurve("(a,b)", EMPTY)).toMatchObject({ by: null, free: ["a", "b"] });
    expect(readCurve("2(1,2)", EMPTY).kind).toBe("problem");
  });
});

describe("a function in pieces", () => {
  it("has a dot at each end, open where the end isn't part of it", () => {
    const { lines, dots, toX, toY } = draw(pieces);
    expect(lines[0].pieces).toHaveLength(2);
    expect(dots).toEqual([
      { color: 0, open: true, at: { x: toX(1), y: expect.closeTo(toY(1), 3) } },
      { color: 0, open: false, at: { x: toX(1), y: expect.closeTo(toY(3), 3) } },
    ]);
  });

  it("has none where the pieces meet, and a full one for a single place", () => {
    expect(draw("\\begin{cases}x&x<1\\\\1&x\\ge1\\end{cases}").dots).toEqual([]);
    const { dots, toY } = draw("\\begin{cases}x&x\\ne1\\\\3&x=1\\end{cases}");
    expect(dots.map(({ open }) => open)).toEqual([true, false]);
    expect(dots[1].at.y).toBeCloseTo(toY(3), 6);
    // Only where it exists.
    expect(
      draw("\\begin{cases}x&0<x\\le1\\end{cases}").dots.map(({ open }) => open),
    ).toEqual([true, false]);
    expect(draw("\\begin{cases}1&x^2<2\\\\0&x^2\\ge2\\end{cases}").dots).toHaveLength(
      4,
    );
  });

  it("is read as people write it", () => {
    const tree = readTex(pieces);
    for (const tex of [
      "\\begin{cases}x^2,&\\text{if } x<1\\\\4-x,&\\text{if } x\\ge1\\end{cases}",
      "\\begin{cases}x^2&\\text{als }x<1\\\\4-x&x\\ge1\\end{cases}",
    ])
      expect(readTex(tex)).toEqual(tree);
    const rest = readTex("\\begin{cases}x^2&x<1\\\\4-x&\\text{anders}\\end{cases}");
    expect(rest).toEqual([
      "Which",
      ["Less", "x", 1],
      ["Power", "x", 2],
      ["Add", 4, ["Negate", "x"]],
    ]);
    for (const one of [tree, rest]) expect(readTex(writeTex(one))).toEqual(one);
    expect(definitionIn(`f(x)=${pieces}`)).toMatchObject({
      name: "f",
      takes: ["x"],
      body: pieces,
    });
    // Equations under each other are still a system.
    expect(readTex("\\begin{cases}x+y=1\\\\x-y=2\\end{cases}")).toMatchObject([
      "List",
      {},
      {},
    ]);
  });

  it("can be defined and filled in on a sheet", () => {
    const line = readLine(`f(x)=${pieces}`, EMPTY);
    if (line.kind !== "defines") throw new Error(line.kind);
    const scope: Scope = {
      functions: { f: { takes: ["x"], body: line.tree, line: 1 } },
      values: {},
    };
    const value = (tex: string) => {
      const own = readLine(tex, scope);
      return own.kind === "task" ? own.tree : own;
    };
    expect(value("f(0)")).toEqual(["Power", 0, 2]);
    expect(value("f(1)")).toEqual(["Add", 4, ["Negate", 1]]);
    expect(value("2f(3)+1")).toEqual([
      "Add",
      ["Multiply", 2, ["Add", 4, ["Negate", 3]]],
      1,
    ]);
    expect(value("f(x)")).toMatchObject({ kind: "drawn" });
    expect(value("f(x)=3")).toMatchObject({
      kind: "problem",
      problem: { why: "unsupported" },
    });
    expect(readCurve("f", scope).kind).not.toBe("empty");
    expect(readCurve("2f(x)", scope)).toMatchObject({ kind: "curve", by: "x" });
    expect(() => chosen(["Which", ["Less", 2, 1], 5])).toThrow();
    expect(readLine("(1,2)", EMPTY)).toEqual({ kind: "drawn", tree: ["Point", 1, 2] });
  });
});

it("writes them all for LaTeX", () => {
  const all = ["x^2+y^2=4", "(\\cos t,2\\sin t)", pieces, "(1,2)"];
  const curves = all.map((tex) => readCurve(tex, EMPTY));
  const tex = plotTex(plotBlock(all), { curves, marks: [] }, lookOf("#1A8458"));
  expect(tex).toContain("axis equal image");
  expect(tex).toContain("mark options={fill=white}");
  expect(tex.match(/addlegendentry/g)).toHaveLength(4);
  expect(tex).not.toMatch(/NaN|Infinity|undefined/);
});

it("opens a plot from before there was more to set for a curve", () => {
  const old: Record<string, unknown> = { ...plotBlock(["x"]) };
  delete old.extras;
  const sheet = readSheet({ version: 1, name: "", blocks: [old] })!;
  const [block] = sheet.blocks;
  if (block.kind !== "plot") throw new Error();
  expect(extraOf(block, 0)).toEqual({ range: null, shade: null });
});
