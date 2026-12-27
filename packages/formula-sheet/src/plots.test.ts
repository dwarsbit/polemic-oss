import { mathBlock, type Line, type Tree } from "@scholarkit/formula";
import { describe, expect, it } from "vitest";
import { plotFor } from "./plots";

const asks = (tree: Tree): Line => ({
  kind: "task",
  tree,
  task: { do: "calculate", tree },
  used: [],
  unknowns: [],
});

describe("the plot beside a line", () => {
  it("shades what an integral with bounds measures", () => {
    const line = mathBlock("\\int_2^0x^2\\,dx");
    const tree: Tree = ["Integrate", ["Power", "x", 2], ["Tuple", "x", 2, 0]];
    expect(plotFor(line, asks(tree), null)).toMatchObject({
      curves: ["x^{2}"],
      of: line.id,
      extras: [{ range: null, shade: { to: null, from: 0, till: 2 } }],
    });
  });

  it("draws nothing under an integral over another name", () => {
    const tree: Tree = ["Integrate", ["Power", "x", 2], ["Tuple", "t", 0, 2]];
    expect(plotFor(mathBlock("\\int_0^2x^2\\,dt"), asks(tree), null)).toBeNull();
  });

  it("draws an equation in x and y as it was written", () => {
    const line = mathBlock("x^2+y^2=4");
    const tree: Tree = ["Equal", ["Add", ["Power", "x", 2], ["Power", "y", 2]], 4];
    expect(plotFor(line, asks(tree), null)?.curves).toEqual(["x^2+y^2=4"]);
  });
});
