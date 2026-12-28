import { lookOf, toPdf, toSvg } from "@scholarkit/plots";
import { describe, expect, it } from "vitest";
import { readCurve } from "./curve.js";
import { evaluate } from "./evaluate.js";
import { fitTable, type Fitted } from "./fitting.js";
import { plotTex } from "./latex.js";
import { plotBlock, type Table } from "./model.js";
import { readSheet } from "./open.js";
import { isShown, namesIn, picture } from "./plot.js";
import { readLine } from "./line.js";
import { EMPTY, type Scope } from "./scope.js";
import { pointsOf, rowsIn } from "./table.js";

const COFFEE =
  "0\t88.0\n2\t77.6\n4\t67.7\n6\t58.9\n8\t52.7\n10\t48.3\n15\t36.9\n20\t32.0\n30\t24.9";
const table = (text: string, kind: string | null, tex = "", more = {}): Table => ({
  x: "t",
  y: "T",
  rows: rowsIn(text)!,
  fit: kind ? { kind: kind as "own", tex, start: {} } : null,
  ...more,
});
const fit = (own: Table, scope = EMPTY) => {
  const found = fitTable(own, scope);
  if (found?.kind !== "fit") throw new Error(JSON.stringify(found));
  return found;
};

describe("rows", () => {
  it("are read from what was copied", () => {
    const wanted = [
      ["1", "2.5"],
      ["2", "3"],
    ];
    for (const text of [
      "1\t2.5\n2\t3",
      "1;2.5\r\n2;3\r\n",
      "1, 2.5\n2, 3",
      "1,2.5\n2,3",
      "  1   2.5\n  2   3",
      "time\ttemperature\n1\t2.5\n2\t3",
      "1\t2.5\t9\n2\t3\t9",
    ])
      expect(rowsIn(text), text).toEqual(wanted);
    expect(rowsIn("0,5;1,5\n1;2")).toEqual([
      ["0,5", "1,5"],
      ["1", "2"],
    ]);
    // One value belongs in one cell, and one column under each other.
    expect(rowsIn("12,5")).toBeNull();
    expect(rowsIn("88,0\n77,6")).toEqual([
      ["88,0", ""],
      ["77,6", ""],
    ]);
    expect(rowsIn("12.5")).toBeNull();
    expect(rowsIn("1\n2")).toEqual([
      ["1", ""],
      ["2", ""],
    ]);
  });

  it("are points when both cells are numbers", () => {
    const own = table("0,5;−2\n1;x\n2;", null);
    own.rows.push(["π", "1/2"]);
    expect(pointsOf(own)).toEqual([
      { x: 0.5, y: -2 },
      { x: Math.PI, y: 0.5 },
    ]);
  });
});

describe("a fit", () => {
  it("of a formula with letters says what they are", () => {
    const found = fit(table(COFFEE, "own", "a e^{-kt}+c"));
    expect(found.open.map(({ name }) => name)).toEqual(["a", "k", "c"]);
    expect(found.open[1].value).toBeCloseTo(0.09267, 4);
    expect(found.r2).toBeCloseTo(0.99927, 4);
    expect(found.tex).toMatch(/^T\(t\)=67\.5\d*\s*e\^\{-0\.092?\d*\s?t\}\+20\.8\d*$/);
    expect(evaluate(found.tree, { t: 0 })).toBeCloseTo(88.37, 1);
    // And that is something the sheet can go on with.
    expect(readLine(found.tex, EMPTY)).toMatchObject({ kind: "defines", name: "T" });
  });

  it("writes each kind as one would", () => {
    const tex = (text: string, kind: string, own = "") =>
      fit(table(text, kind, own)).tex;
    expect(tex("0 1\n1 3\n2 5", "line")).toBe("T(t)=2t+1");
    expect(tex("0 1\n1 -1\n2 -3", "line")).toBe("T(t)=1-2t");
    expect(tex("1 3\n2 6\n3 9", "line")).toBe("T(t)=3t");
    expect(tex("0 4\n1 3\n2 4\n3 7", "parabola")).toBe("T(t)=t^{2}-2t+4");
    expect(tex("0 5\n1 5\n2 5", "line")).toBe("T(t)=5");
    expect(tex("1 3\n2 12\n3 27", "power")).toBe("T(t)=3t^{2}");
    expect(tex("0 2\n1 4\n2 8", "exponential")).toMatch(/^T\(t\)=2e\^\{0\.693\d*t\}$/);
    // −(−2t) is 2t.
    expect(tex("0 0\n1 2\n2 4", "own", "-kt")).toBe("T(t)=2t");
    expect(tex("0 1\n1 3\n2 5", "own", "y=mx+b")).toBe("T(t)=2t+1");
  });

  it("has enough digits to go through the points", () => {
    const far = fit(table("1990 100.5\n2000 121\n2010 139\n2020 161.5", "line"));
    const line = readCurve(far.tex, EMPTY);
    if (line.kind !== "curve") throw new Error();
    expect(evaluate(line.tree, { t: 2005 })).toBeCloseTo(
      evaluate(far.tree, { t: 2005 }),
      0,
    );
  });

  it("takes what the lines above say", () => {
    const scope: Scope = {
      functions: {},
      values: {
        c: { tree: 20, line: 1, written: true },
        t: { tree: 3, line: 2, written: false },
      },
    };
    const found = fit(table(COFFEE, "own", "a e^{-kt}+c"), scope);
    expect(found.open.map(({ name }) => name)).toEqual(["a", "k"]);
  });

  it("says why there is none", () => {
    const kind = (own: Table) => fitTable(own, EMPTY);
    expect(kind(table("1 2", "line"))).toEqual({ kind: "few", wants: 2 });
    expect(kind(table("1 2\n1 3\n1 4", "line"))).toEqual({ kind: "few", wants: 2 });
    expect(kind(table("1 2\n2 3", "own", "at^2+bt+c"))).toEqual({
      kind: "few",
      wants: 3,
    });
    expect(kind(table("-1 2\n2 3", "power"))).toEqual({ kind: "none", open: [] });
    expect(kind(table("1 2\n2 3", "own", "a\\ln(-t)"))).toEqual({
      kind: "none",
      open: ["a"],
    });
    expect(kind(table("1 2\n2 3", "own", "a+"))).toMatchObject({ kind: "problem" });
    expect(kind(table("1 2\n2 3", "own", "(t,a)"))).toMatchObject({ kind: "problem" });
    expect(kind(table("1 2\n2 3", "own"))).toBeNull();
    expect(kind(table("1 2\n2 3", null))).toBeNull();
  });
});

describe("a plot of points", () => {
  const size = { width: 720, height: 300 };
  const block = { ...plotBlock([]), table: table(COFFEE, "own", "a e^{-kt}+c") };
  const shown = {
    curves: [],
    marks: [],
    fitted: fitTable(block.table, EMPTY) as Fitted,
  };

  it("shows all of them, close by, with the fit in the next color", () => {
    const own = picture(block, shown, size);
    expect(own.dots).toHaveLength(9);
    expect(own.x.from).toBe(0);
    expect(own.x.to).toBeCloseTo(31.5);
    expect([own.y.from, own.y.to]).toEqual([0, 100]);
    expect(own.lines.map(({ color }) => color)).toEqual([1]);
    expect(new Set(own.dots.map(({ color }) => color))).toEqual(new Set([0]));
    expect(namesIn(own, block, shown)).toMatchObject([
      { sign: "dot", tex: "T" },
      { sign: "line" },
    ]);
    expect(isShown(block, shown)).toBe(true);
  });

  it("stands beside curves, also round ones", () => {
    const beside = (tex: string) => {
      const curves = [readCurve(tex, EMPTY)];
      const both = { ...plotBlock([tex]), table: table("1 1\n3 5", null) };
      return picture(both, { curves, marks: [] }, size);
    };
    expect(beside("x^2").x.to).toBeLessThan(4);
    const round = beside("x^2+y^2=4");
    expect(round.equal).toBe(true);
    expect(round.y.to).toBeGreaterThan(5);
    expect(round.dots.every(({ color }) => color === 1)).toBe(true);
  });

  it("is in every file", () => {
    const own = picture(block, shown, size);
    expect(toSvg(own, lookOf("#1A8458")).match(/<circle/g)).toHaveLength(9);
    expect(toPdf(own, lookOf("#1A8458")).length).toBeGreaterThan(1000);
    const tex = plotTex(block, shown, lookOf("#1A8458"));
    expect(tex).toContain("only marks, mark=*, curve1");
    expect(tex).toContain("\\addlegendentry{$T(t)=");
  });

  it("is kept in the sheet, and checked when it is opened", () => {
    const open = (own: unknown) => {
      const [read] = readSheet({
        version: 1,
        blocks: [{ ...block, table: own }],
      })!.blocks;
      return read.kind === "plot" ? read : null;
    };
    expect(open(block.table)).toEqual(block);
    expect(open(undefined)).toMatchObject({ table: null, curves: [""] });
    expect(
      open({
        x: "\\evil",
        y: 4,
        rows: [[1, "2"], "x", ["1", "2", "3"]],
        fit: { kind: "own", tex: "at", start: { a: 1, b: "2", "x y": 3 } },
      })?.table,
    ).toEqual({
      x: "x",
      y: "y",
      rows: [
        ["", "2"],
        ["", ""],
        ["1", "2"],
      ],
      fit: { kind: "own", tex: "at", start: { a: 1 } },
    });
    expect(open({ rows: [], fit: { kind: "spline" } })?.table?.fit).toBeNull();
  });
});
