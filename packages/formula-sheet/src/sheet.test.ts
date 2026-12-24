import {
  mathBlock,
  newSheet,
  NoServer,
  plotBlock,
  textBlock,
  type Results,
} from "@scholarkit/formula";
import { describe, expect, it, vi } from "vitest";
import { insertAfter, moveBlock, removeBlock } from "./edit";
import { linesOf, neededFor, plainTex } from "./FormulaCard";
import { askServer } from "./server";

const line = mathBlock("x^2=4");
const plot = plotBlock(["x^2", "4"], line.id);
const sheet = newSheet("Test", [line, plot]);

it("takes only the lines along that an equation needs", async () => {
  const tex = ["k=0.35", "q=3", "N_0=100k", "6400", "N_{0} e^{t}=6400"];
  const blocks = tex.map((one) => mathBlock(one));
  const defines = (name: string) => ({
    kind: "math" as const,
    line: { kind: "defines" as const, name, takes: [], tree: 1, task: null },
    answer: null,
    working: false,
  });
  const results: Results = new Map(
    ["k", "q", "N_0"].map((name, n) => [blocks[n].id, defines(name)]),
  );
  expect(neededFor(newSheet("", blocks), results).blocks).toEqual(
    [0, 2, 4].map((n) => blocks[n]),
  );
});

describe("changing a sheet", () => {
  it("keeps a plot when its line goes", () => {
    expect(removeBlock(sheet, line.id).blocks).toEqual([{ ...plot, of: null }]);
  });
  it("always leaves a line to type on", () => {
    const one = newSheet("Test", [line]);
    expect(removeBlock(one, line.id).blocks).toMatchObject([{ kind: "math", tex: "" }]);
  });
  it("puts text in the place of an empty line", () => {
    const empty = mathBlock();
    const text = textBlock("Solve this.");
    expect(insertAfter(newSheet("", [empty]), empty.id, text).blocks).toEqual([text]);
    expect(insertAfter(sheet, line.id, text).blocks[1]).toBe(text);
  });
  it("moves a block, but not off the page", () => {
    expect(moveBlock(sheet, plot.id, -1).blocks[0]).toBe(plot);
    expect(moveBlock(sheet, line.id, -1)).toBe(sheet);
  });
});

describe("an equation from a paper", () => {
  it("leaves out what only sets it", () => {
    expect(plainTex("x^2 &= 4 \\label{eq:a}. % note")).toBe("x^2 = 4");
    expect(plainTex("\\begin{pmatrix}1&2\\end{pmatrix}")).toContain("1&2");
  });
  it("splits work that is written under each other", () => {
    const work = "\\begin{aligned}2x+4&=10\\\\[4pt]\n2x&=6\\end{aligned}";
    expect(linesOf(work)).toEqual(["2x+4=10", "2x=6"]);
    expect(linesOf("\\begin{cases}x=1\\\\y=2\\end{cases}")).toHaveLength(1);
  });
});

describe("asking the server", () => {
  const question = { task: { do: "calculate", tree: 1 }, steps: false } as const;
  const ask = (answer: Response | Error) =>
    askServer(
      vi.fn(() =>
        answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer),
      ) as never,
    )(question);

  it.each([
    [new Response("{}", { status: 401 }), "signIn"],
    [new Response("{}", { status: 429 }), "busy"],
    [new TypeError("Failed to fetch"), "offline"],
  ])("says why there is no answer", async (answer, why) => {
    const error = await ask(answer).catch((one: unknown) => one);
    expect(error).toBeInstanceOf(NoServer);
    expect(error).toMatchObject({ why });
  });
  it("doesn't ask twice for what it was told", async () => {
    const send = vi.fn(() => Promise.resolve(new Response('{"tree":1}')));
    const asks = askServer(send as never);
    expect(await asks(question)).toEqual({ tree: 1 });
    expect(await asks(question)).toEqual({ tree: 1 });
    expect(send).toHaveBeenCalledOnce();
  });
  it("takes a server without this for one that doesn't know", async () => {
    expect(await ask(new Response("", { status: 404 }))).toEqual({});
  });
});
