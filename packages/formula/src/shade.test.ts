import { lookOf, toSvg, type Point } from "@scholarkit/plots";
import { describe, expect, it } from "vitest";
import { readCurve } from "./curve.js";
import { plotTex } from "./latex.js";
import { readLine } from "./line.js";
import { extraOf, plotBlock, withoutCurve, type Extra, type Shade } from "./model.js";
import { readSheet } from "./open.js";
import { areasIn, namesIn, picture } from "./plot.js";
import { EMPTY } from "./scope.js";
import { firstShade } from "./shade.js";

const size = { width: 720, height: 300 };
const shading = (to: number | null, from: number, till: number): Extra => ({
  range: null,
  shade: { to, from, till },
});
const drawAll = (all: string[], extras: Extra[] = [], change = {}) => {
  const block = { ...plotBlock(all), extras, ...change };
  const curves = all.map((tex) => readCurve(tex, EMPTY));
  return { block, curves, own: picture(block, { curves, marks: [] }, size) };
};
const first = (all: string[], own = 0, sight: [number, number] = [-10, 10]) => {
  const { block, curves } = drawAll(all);
  return firstShade(block, curves, own, sight);
};
const close = (shade: Shade | null) =>
  shade && [shade.to, Number(shade.from.toFixed(6)), Number(shade.till.toFixed(6))];
/** By the rule that a line to the edge crosses an odd number of times from inside. */
const isIn = (rings: Point[][], { x, y }: Point): boolean =>
  rings
    .flatMap((ring) => ring.map((a, n) => [a, ring[(n + 1) % ring.length]]))
    .filter(
      ([a, b]) =>
        a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x),
    ).length %
    2 ===
  1;

describe("an inequality", () => {
  it("shades one side, with a dashed edge that doesn't count", () => {
    const { own } = drawAll(["y<x+2", "y\\ge x^2"], [], {
      x: { range: [-4, 4], label: "" },
      y: { range: [-1, 7], label: "" },
    });
    const at = (x: number, y: number) => ({ x: own.toX(x), y: own.toY(y) });
    const [line, parabola] = own.areas.map(({ rings }) => rings);
    expect(isIn(line, at(3, 1))).toBe(true);
    expect(isIn(line, at(-3, 1))).toBe(false);
    expect(isIn(parabola, at(0, 6))).toBe(true);
    expect(isIn(parabola, at(3, 6))).toBe(false);
    expect([line, parabola].every((one) => isIn(one, at(0.5, 1)))).toBe(true);
    expect(own.lines.map(({ dashed }) => dashed)).toEqual([true, false]);
  });

  it("holds together with others, each edge as far as they reach", () => {
    const { own } = drawAll(["0<x<3", "\\begin{cases}y>0\\\\x+y\\le2\\end{cases}"]);
    expect(own.areas).toHaveLength(2);
    const [left, right] = own.lines.filter(({ color }) => color === 0);
    expect(left.pieces[0][0].x).toBeCloseTo(own.toX(0));
    expect(right.pieces[0][0].x).toBeCloseTo(own.toX(3));
    const [bottom, slope] = own.lines.filter(({ color }) => color === 1);
    // The axis is the edge up to where x + y = 2.
    expect(Math.max(...bottom.pieces.flat().map(({ x }) => x))).toBeCloseTo(
      own.toX(2),
      1,
    );
    expect(Math.max(...slope.pieces.flat().map(({ y }) => y))).toBeCloseTo(
      own.toY(0),
      1,
    );
    expect([bottom.dashed, slope.dashed]).toEqual([true, false]);
  });

  it("works for a disc, and for one with a gap in it", () => {
    const { own } = drawAll(["1\\le x^2+y^2<4"]);
    expect(own.equal).toBe(true);
    const inside = (x: number, y: number) =>
      isIn(own.areas[0].rings, { x: own.toX(x), y: own.toY(y) });
    expect([inside(0, 0), inside(1.5, 0), inside(0, -1.5), inside(2.2, 0)]).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(own.lines.map(({ dashed }) => dashed)).toEqual([false, true]);
  });

  it("takes sliders, and isn't read into what is none", () => {
    expect(readCurve("y<ax+2", EMPTY)).toMatchObject({ kind: "region", free: ["a"] });
    expect(readCurve("a<b", EMPTY).kind).toBe("problem");
    expect(readCurve("y\\ne x", EMPTY).kind).toBe("problem");
    expect(readCurve("\\begin{cases}y<2\\\\y=x\\end{cases}", EMPTY).kind).toBe(
      "problem",
    );
  });

  it("is something to look at on the sheet when it is about x and y", () => {
    expect(readLine("y<x+2", EMPTY).kind).toBe("drawn");
    expect(readLine("\\begin{cases}y>0\\\\x+y\\le2\\end{cases}", EMPTY).kind).toBe(
      "drawn",
    );
    expect(readLine("x^2<4", EMPTY)).toMatchObject({ kind: "task" });
    expect(readLine("a<b", EMPTY).kind).toBe("problem");
  });
});

describe("a shade", () => {
  it("lies between two curves, with its area in it", () => {
    const { own, block, curves } = drawAll(["x+2", "x^2"], [shading(1, -1, 2)]);
    expect(own.notes.map(({ text }) => text)).toEqual(["4.5"]);
    expect(areasIn(block, curves).get(0)).toBe("4.5");
    const inside = (x: number, y: number) =>
      isIn(own.areas[0].rings, { x: own.toX(x), y: own.toY(y) });
    expect(inside(0.5, 1)).toBe(true);
    expect(inside(2.5, 5)).toBe(false);
    expect(isIn(own.areas[0].rings, own.notes[0].at)).toBe(true);
  });

  it("goes down to the axis, and counts what lies below it as area too", () => {
    const { own, block, curves } = drawAll(
      ["\\sin x"],
      [shading(null, 0, 2 * Math.PI)],
    );
    expect(own.notes.map(({ text }) => text)).toEqual(["2", "2"]);
    expect(areasIn(block, curves).get(0)).toBe("4");
    // Many of them would only be in each other's way.
    const many = drawAll(["\\sin(4x)"], [shading(null, 0, 2 * Math.PI)]);
    expect(many.own.notes).toEqual([]);
    expect(areasIn(many.block, many.curves).get(0)).toBe("4");
  });

  it("minds jumps, and says nothing of an area without an end", () => {
    const pieces = "\\begin{cases}x^2&x<1\\\\4-x&x\\ge1\\end{cases}";
    const jump = drawAll([pieces], [shading(null, 0, 4)]);
    expect(areasIn(jump.block, jump.curves).get(0)).toBe("4.833");
    for (const [tex, from, till] of [
      ["\\frac{1}{x}", 0, 1],
      ["\\frac{1}{x}", -1, 1],
      ["\\frac{1}{x^2}", -1, 2],
      ["\\tan x", 0, 3],
    ] as const) {
      const pole = drawAll([tex], [shading(null, from, till)]);
      expect(pole.own.areas[0].rings.length, tex).toBeGreaterThan(0);
      expect(pole.own.notes, tex).toEqual([]);
      expect(areasIn(pole.block, pole.curves).size, tex).toBe(0);
    }
    expect(drawAll(["\\ln x"], [shading(null, 0, 1)]).own.notes[0].text).toBe("1");
    const root = drawAll(["\\sqrt{x}"], [shading(null, -2, 4)]);
    for (const { x } of root.own.areas[0].rings.flat())
      expect(x).toBeGreaterThanOrEqual(root.own.toX(0) - 0.01);
  });

  it("starts with what the curve encloses", () => {
    expect(close(first(["x+2", "x^2"]))).toEqual([1, -1, 2]);
    expect(close(first(["x^2-4"]))).toEqual([null, -2, 2]);
    expect(close(first(["\\sin x"]))).toEqual([null, 0, 3.141593]);
    expect(close(first(["x^2"]))).toEqual([null, -5, 5]);
    expect(close(first(["\\frac{1}{x}", "3"], 0, [0, 24]))).toEqual([null, 6, 18]);
    expect(first(["x^2+y^2=4"])).toBeNull();
  });

  it("goes when its curve goes", () => {
    const block = {
      ...plotBlock(["x", "x^2", "x^3"]),
      extras: [shading(1, 0, 1), shading(null, 0, 1), shading(0, 0, 1)],
    };
    const to = (gone: number) =>
      withoutCurve(block, gone).extras.map(({ shade }) => shade && shade.to);
    expect(to(0)).toEqual([null, null]);
    expect(withoutCurve(block, 0).extras[0].shade).not.toBeNull();
    expect(withoutCurve(block, 0).extras[1].shade).toBeNull();
    expect(to(1)).toEqual([null, 0]);
    expect(to(2)).toEqual([1, null]);
  });

  it("is kept in the sheet, and checked when it is opened", () => {
    const block = drawAll(["x", "x^2"], [shading(1, 0, 1)]).block;
    const open = (extras: unknown) => {
      const sheet = readSheet({ version: 1, blocks: [{ ...block, extras }] })!;
      const [own] = sheet.blocks;
      return own.kind === "plot" ? extraOf(own, 0).shade : null;
    };
    expect(open(block.extras)).toEqual({ to: 1, from: 0, till: 1 });
    for (const shade of [
      { to: 0, from: 0, till: 1 },
      { to: 1, from: 1, till: 0 },
      { to: "1", from: 0, till: 1 },
      { to: 99, from: 0, till: 1 },
      { from: 0, till: Infinity, to: null },
    ])
      expect(open([{ shade }]), JSON.stringify(shade)).toBeNull();
  });

  it("is in every file", () => {
    const { own, block, curves } = drawAll(["x+2", "x^2"], [shading(1, -1, 2)]);
    const svg = toSvg(own, lookOf("#1A8458"));
    expect(svg).toContain('fill-opacity="0.16"');
    expect(svg).toContain(">4.5</text>");
    const tex = plotTex(block, { curves, marks: [] }, lookOf("#1A8458"));
    expect(tex).toContain("\\fill[curve1, fill opacity=0.16");
    expect(tex).toContain("{4.5}");
    const region = drawAll(["y<x"]);
    expect(
      namesIn(region.own, region.block, { curves: region.curves, marks: [] }),
    ).toMatchObject([{ sign: "dashed" }]);
  });
});
