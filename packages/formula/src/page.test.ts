import { lookOf, type Outline } from "@scholarkit/plots";
import { expect, it } from "vitest";
import { sheetIn } from "./kept.js";
import { checkBlock, mathBlock, newSheet, plotBlock, textBlock } from "./model.js";
import { toPageSvg } from "./page.js";
import type { Results } from "./run.js";

const box: Outline = {
  path: [["M", 0, 0], ["L", 1, 0], ["L", 1, -1], ["Z"]],
  width: 1,
  up: 1,
  down: 0.2,
};

it("draws a whole sheet and holds it", () => {
  const line = mathBlock("x+1=3");
  const plot = plotBlock(["x"], line.id);
  const sheet = newSheet("Test", [
    textBlock(`A < B, and $x$ is ${"long ".repeat(60)}`),
    line,
    plot,
    checkBlock(["x=2", ""]),
  ]);
  const results: Results = new Map([
    [
      line.id,
      {
        kind: "math",
        line: null,
        working: false,
        answer: {
          kind: "solutions",
          names: ["x"],
          found: [[2]],
          approx: [[null]],
          whole: null,
          complex: false,
          between: null,
          checked: true,
        },
      },
    ],
    [plot.id, { kind: "plot", curves: [null], marks: [] }],
  ]);
  const asked: string[] = [];
  const svg = toPageSvg(sheet, results, lookOf("#1A8458"), (tex) => {
    asked.push(tex);
    return tex === "x=2" ? null : box;
  });
  expect(asked).toEqual(["x", "x+1=3", "x=2", "x=2"]);
  expect(svg).toContain("&lt;");
  expect(svg).toContain(`area-${plot.id}`);
  // A formula that can't be set stays readable.
  expect(svg).toContain(">x=2</text>");
  expect(svg).not.toMatch(/NaN|undefined/);
  expect(sheetIn(svg)?.blocks).toHaveLength(4);
});
