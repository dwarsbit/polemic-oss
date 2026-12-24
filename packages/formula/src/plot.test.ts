import { describe, expect, it } from "vitest";
import { readCurve } from "./curve";
import { lookOf, sheetIn, toPdf, toSvg } from "./draw";
import { plotTex, textTex } from "./latex";
import { fromLink, toLink } from "./link";
import { checkBlock, mathBlock, newSheet, plotBlock, textBlock } from "./model";
import { readSheet } from "./open";
import { picture, sidesOf, slidersOf, ticksOf, withLegend, type Outline } from "./plot";
import { EMPTY } from "./scope";

const look = lookOf("#1A8458");
const size = { width: 720, height: 280 };
const draw = (tex: string, marks: number[] = []) => {
  const block = plotBlock([tex]);
  return picture(block, [readCurve(tex, EMPTY)], marks, size);
};

describe("a plot", () => {
  it("breaks where a curve does", () => {
    expect(draw("\\frac{1}{x}").lines[0].pieces).toHaveLength(2);
    expect(draw("\\tan(x)").lines[0].pieces).toHaveLength(5);
    expect(draw("\\lfloor x\\rfloor").lines[0].pieces.length).toBeGreaterThan(10);
    expect(draw("x^3").lines[0].pieces).toHaveLength(1);
  });

  it("starts √x at 0", () => {
    const { lines, toX, toY } = draw("\\sqrt{x}");
    expect(lines[0].pieces[0][0].x).toBeCloseTo(toX(0), 3);
    expect(lines[0].pieces[0][0].y).toBeCloseTo(toY(0), 1);
  });

  it("counts in π for waves", () => {
    expect(draw("\\sin(x)").x.ticks.map(({ label }) => label)).toContain("π/2");
    expect(draw("x^2").x.ticks.map(({ label }) => label)).toContain("−10");
  });

  it("isn't flattened by a pole", () => {
    const { y } = draw("\\frac{1}{x-1}");
    expect(y.to - y.from).toBeLessThan(20);
  });

  it("keeps the point where the curves meet in sight when one runs away", () => {
    const block = plotBlock(["6400", "200e^{0.35t}"]);
    const curves = block.curves.map((tex) => readCurve(tex, EMPTY));
    const { y } = picture(block, curves, [Math.log(32) / 0.35], size);
    expect(y.from).toBe(0);
    expect(y.to).toBeGreaterThan(6400);
    expect(y.to).toBeLessThan(25000);
  });

  it("gives names without a value a slider", () => {
    const block = plotBlock(["a\\sin(bx)"]);
    expect(
      slidersOf(block, [readCurve(block.curves[0], EMPTY)]).map(({ name }) => name),
    ).toEqual(["a", "b"]);
  });

  const drawAll = (all: string[], change = {}) => {
    const block = { ...plotBlock(all), ...change };
    const curves = all.map((tex) => readCurve(tex, EMPTY));
    return { block, curves, own: picture(block, curves, [], size) };
  };

  it("draws x = 2 as an upright line", () => {
    const { lines, toX, y } = draw("x=2");
    const [piece] = lines[0].pieces;
    expect(piece.every((at) => Math.abs(at.x - toX(2)) < 1e-9)).toBe(true);
    expect([y.from, y.to]).toEqual([-10, 10]);
    // Beside another curve it is a dashed level, as a constant is, and it stays in sight.
    const { own } = drawAll(["\\frac{1}{x-20}", "x=20", "y=1"]);
    expect(own.lines.map(({ dashed }) => dashed)).toEqual([false, true, true]);
    expect(own.x.to).toBeGreaterThan(20);
    expect(own.lines[1].pieces[0][0].x).toBeCloseTo(own.toX(20), 6);
    expect(own.lines[2].pieces[0][0].y).toBeCloseTo(own.toY(1), 6);
  });

  it("lies x = y² on its side", () => {
    const { lines, toX, toY } = draw("x=y^2");
    const piece = lines[0].pieces[0];
    const tip = piece.reduce((a, b) => (a.x < b.x ? a : b));
    expect(tip.x).toBeCloseTo(toX(0), 0);
    expect(tip.y).toBeCloseTo(toY(0), 0);
    // But where something is at a time runs along the time.
    expect(draw("x=t^2").lines[0].pieces[0].at(-1)!.y).toBeCloseTo(
      draw("t^2").toY(100),
      0,
    );
  });

  it("gives a line at x = a a slider", () => {
    const { block, curves } = drawAll(["x^2", "x=a"]);
    expect(slidersOf(block, curves).map(({ name }) => name)).toEqual(["a"]);
  });

  it("goes around a point for r = 1 + cos θ", () => {
    const { lines, x, y, toX, toY } = draw("r=1+\\cos\\theta");
    const places = lines[0].pieces.flat();
    const far = Math.max(...places.map((at) => at.x));
    expect(far).toBeCloseTo(toX(2), 1);
    expect(Math.min(...places.map((at) => at.y))).toBeCloseTo(toY(1.299), 0);
    expect(y.from).toBeLessThan(-1.29);
    // As wide as it is high for as much.
    const unit = toX(1) - toX(0);
    expect((toY(0) - toY(1)) / unit).toBeGreaterThan(0.97);
    expect((toY(0) - toY(1)) / unit).toBeLessThan(1.03);
    expect(x.ticks.map(({ label }) => label)).not.toContain("π");
    expect(draw("r=2").equal).toBe(true);
    expect(draw("x^2").equal).toBe(false);
  });

  it("knows how far around a curve goes", () => {
    const radius = (tex: string, angle: number) => {
      const { lines, toX, toY } = draw(tex);
      const at = (n: number) => lines[0].pieces[0][n];
      const one = at(Math.round((angle / (2 * Math.PI)) * 960));
      return Math.hypot(
        (one.x - toX(0)) / (toX(1) - toX(0)),
        (one.y - toY(0)) / (toY(1) - toY(0)),
      );
    };
    expect(radius("r(\\theta)=2", 1)).toBeCloseTo(2, 6);
    expect(radius("r=\\theta", 6 * Math.PI)).toBeCloseTo(6 * Math.PI, 6);
    expect(radius("r=\\cos(\\frac{\\theta}{2})", 4 * Math.PI)).toBeCloseTo(1, 6);
    // A radius against time is no circle.
    expect(draw("r=2t").lines[0].pieces[0]).toHaveLength(481);
    // An upright line, written around a point, is cut where it leaves the picture.
    expect(draw("r=\\frac{1}{\\cos\\theta}").lines[0].pieces.length).toBeGreaterThan(1);
  });

  it("follows the range someone sets, around a point too", () => {
    const { own } = drawAll(["r=2"], { x: { range: [-4, 4], label: "" } });
    expect([own.x.from, own.x.to]).toEqual([-4, 4]);
    expect(own.y.to).toBeLessThan(4);
    const mixed = drawAll(["r=2", "x"]).own;
    // r = 2 is only a circle where nothing else runs along an axis.
    expect(mixed.lines[0].dashed).toBe(true);
  });

  it("has round numbers along its sides", () => {
    expect(ticksOf(0, 1, 5).map(({ label }) => label)).toEqual([
      "0",
      "0.2",
      "0.4",
      "0.6",
      "0.8",
      "1",
    ]);
    expect(ticksOf(0, 10, 4).map(({ label }) => label)).toEqual([
      "0",
      "2.5",
      "5",
      "7.5",
      "10",
    ]);
  });

  it("splits an equation in its sides", () => {
    expect(sidesOf("T(t)=40")).toEqual(["T(t)", "40"]);
    expect(sidesOf("\\sum_{n=1}^{5} n")).toBeNull();
  });
});

describe("pictures", () => {
  const sheet = newSheet("Café (π)", [plotBlock(["x^2"])]);

  it("hold their sheet", () => {
    const drawn = draw("x^2", [2]);
    for (const file of [toSvg(drawn, look, sheet), toPdf(drawn, look, sheet)])
      expect(sheetIn(file)).toMatchObject({ name: "Café (π)", blocks: sheet.blocks });
    expect(sheetIn("<svg></svg>")).toBeNull();
  });

  it("say which curve is which when there are several", () => {
    const all = ["x^2", "\\sqrt{x}", "4"];
    const block = plotBlock(all);
    const curves = all.map((tex) => readCurve(tex, EMPTY));
    const bare = picture(block, curves, [], size);
    const box: Outline = {
      path: [["M", 0, 0], ["L", 1, 0], ["C", 1, 0, 1, -1, 0, -1], ["Z"]],
      width: 3,
      up: 1,
      down: 0.2,
    };
    const own = withLegend(bare, block, curves, (tex) =>
      tex.includes("sqrt") ? box : null,
    );
    expect(own.height).toBeGreaterThan(bare.height);
    expect(own.legend!.map(({ name }) => name)).toEqual(["x²", box, "4"]);
    const svg = toSvg(own, look);
    expect(svg).toContain(">x²</text>");
    expect(svg).toMatch(/<path fill="#1c1917" d="M[\d.]+ [\d.]+L/);
    expect(toPdf(own, look).length).toBeGreaterThan(toPdf(bare, look).length);
    expect(withLegend(draw("x^2"), block, curves, () => null).legend).toBeUndefined();
    // Names that don't fit beside each other go on more rows.
    const wide = withLegend(bare, block, curves, () => ({ ...box, width: 30 }));
    expect(new Set(wide.legend!.map(({ at }) => at.y)).size).toBe(3);
  });

  it("have the page's colors, names and points in LaTeX", () => {
    const all = ["\\frac{1}{x}", "2"];
    const tex = plotTex(
      plotBlock(all),
      all.map((one) => readCurve(one, EMPTY)),
      [0.5],
      look,
    );
    expect(tex).toContain("\\definecolor{curve2}{HTML}{B64466}");
    expect(tex).toContain("thick, curve2, dashed]");
    expect(tex.match(/addlegendentry/g)).toHaveLength(2);
    expect(tex.match(/forget plot/g)).toHaveLength(2);
    expect(tex).toContain("\\addlegendentry{$\\frac{1}{x}$}");
    expect(tex).toMatch(/node\[black, above right\] \{\(0\.5, 2\)\}/);
  });

  it("are written for LaTeX too", () => {
    const tex = plotTex(plotBlock(["x^2"]), [readCurve("x^2", EMPTY)], [2], look);
    expect(tex).toContain("\\addplot[thick, curve1] coordinates {(");
    expect(tex).not.toMatch(/NaN|Infinity/);
  });
});

it("escapes text for LaTeX, but not its formulas", () => {
  expect(textTex("50% of $x_1$ & a_b\\")).toBe(
    "50\\% of $x_1$ \\& a\\_b\\textbackslash{}",
  );
});

describe("sheets from outside", () => {
  it("come through a link", () => {
    const sheet = newSheet("One", [
      textBlock("Hi"),
      mathBlock("x=1", { do: "solve", name: "x" }),
      checkBlock(["a", "b"]),
    ]);
    expect(fromLink(toLink(sheet))).toEqual({ ...sheet, id: expect.any(String) });
    expect(fromLink("nonsense")).toBeNull();
  });

  it("are checked", () => {
    expect(readSheet({ version: 2, blocks: [] })).toBeNull();
    const sheet = readSheet({
      version: 1,
      name: 5,
      blocks: [
        { kind: "math", tex: "x", ask: { do: "drop" } },
        {
          kind: "plot",
          curves: [1, "x"],
          x: { range: [5, 1] },
          sliders: [{ name: "__proto__", from: 0, to: 1, at: 0 }],
        },
        { kind: "script" },
      ],
    })!;
    expect(sheet.blocks).toMatchObject([
      { kind: "math", ask: null },
      { kind: "plot", curves: ["", "x"], x: { range: null }, sliders: [] },
    ]);
  });
});
