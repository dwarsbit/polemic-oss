import { describe, expect, it } from "vitest";
import type { Port } from "./host.js";
import { JOBS } from "./jobs.js";
import { answerTex } from "./latex.js";
import {
  checkBlock,
  mathBlock,
  newSheet,
  plotBlock,
  textBlock,
  type Block,
} from "./model.js";
import { Runner, type Results } from "./run.js";
import { createSolver, NoServer, type AskServer } from "./solver.js";
import type { Request, Response } from "./worker.js";

/** A worker on this side, so that the test sees the real engine. */
export function port(): Port {
  const own: Port = {
    onmessage: null,
    onerror: null,
    terminate: () => {
      own.onmessage = null;
    },
    postMessage: ({ id, job, with: given }: Request) => {
      setTimeout(() => {
        let data: Response;
        try {
          const run = JOBS[job] as (...all: unknown[]) => unknown;
          // As it crosses to a worker and back.
          data = { id, result: structuredClone(run(...structuredClone(given))) };
        } catch (error) {
          data = { id, error: String(error) };
        }
        own.onmessage?.({ data });
      });
    },
  };
  return own;
}

const isDone = (results: Results, blocks: Block[]) =>
  blocks.every((block) => {
    if (block.kind === "text") return true;
    const one = results.get(block.id);
    return one?.kind === "plot" ? one.curves.every(Boolean) : one && !one.working;
  });

function work(blocks: Block[], server: AskServer | null = null): Promise<Results> {
  return new Promise((resolve) => {
    const runner = new Runner(createSolver(server, port), (results) => {
      if (isDone(results, blocks)) resolve(results);
    });
    runner.update(newSheet("Test", blocks));
  });
}

const said = (results: Results, block: Block) => {
  const one = results.get(block.id);
  return one?.kind === "math" && one.answer ? answerTex(one.answer) : null;
};

describe("a sheet", () => {
  it("carries what a line defines and finds to the lines below", async () => {
    const [f, k, t] = ["T(t)=20+70e^{-kt}", "T(5)=65", "T(t)=40"].map((tex) =>
      mathBlock(tex),
    );
    const plot = plotBlock(["T(t)", "40"], t.id);
    const results = await work([textBlock("Coffee"), f, k, t, plot]);
    expect(said(results, k)).toEqual({
      exact: "k=\\frac{\\ln\\left(\\frac{14}{9}\\right)}{5}",
      approx: "0.0884",
    });
    expect(said(results, t)?.approx).toBe("14.18");
    const drawn = results.get(plot.id);
    if (drawn?.kind !== "plot") throw new Error("no plot");
    expect(drawn.marks[0]).toBeCloseTo(14.177, 2);
    expect(drawn.curves[0]).toMatchObject({ kind: "curve", by: "t", free: [] });
  });

  it("knows a matrix by its name", async () => {
    const [a, det, bars, times] = [
      "A=\\begin{pmatrix}2&1\\\\5&3\\end{pmatrix}",
      "\\det(A)",
      "|A|",
      "A\\cdot A^{-1}",
    ].map((tex) => mathBlock(tex));
    const results = await work([a, det, bars, times]);
    expect(said(results, det)?.exact).toBe("1");
    expect(said(results, bars)?.exact).toBe("1");
    expect(said(results, times)?.exact).toContain("1&0");
  });

  it("marks where two curves meet", async () => {
    const system = mathBlock("\\begin{cases}y=x^2-2\\\\y=x\\end{cases}");
    const plot = plotBlock(["x^2-2", "x"], system.id);
    const results = await work([system, plot]);
    expect(said(results, system)?.exact).toMatch(/^x=/);
    const drawn = results.get(plot.id);
    expect(drawn?.kind === "plot" && [...drawn.marks].sort()).toEqual([-1, 2]);
  });

  it("lets a later definition take over", async () => {
    const [a, b, c] = ["a=2", "a=3", "ax=12"].map((tex) => mathBlock(tex));
    expect(said(await work([a, b, c]), c)?.exact).toBe("x=4");
  });

  it("checks work with what stands above it", async () => {
    const check = checkBlock(["ax=12", "x=6"]);
    const results = await work([mathBlock("a=2"), check]);
    expect(results.get(check.id)).toMatchObject({ verdicts: [{ is: "given" }, {}] });
  });

  it("asks the server for what is too hard here, and checks the reply", async () => {
    const hard = mathBlock("\\int \\frac{1}{\\cos(x)}\\,dx");
    const reply = {
      value: ["Ln", ["Abs", ["Add", ["Tan", "x"], ["Divide", 1, ["Cos", "x"]]]]],
    };
    expect(said(await work([hard], async () => reply), hard)?.exact).toContain("\\ln");
    const wrong = await work([hard], async () => ({ value: "x" }));
    expect(wrong.get(hard.id)).toMatchObject({
      answer: { kind: "unsolved", why: "cantTell" },
    });
    const away = await work([hard], () => Promise.reject(new NoServer("signIn")));
    expect(away.get(hard.id)).toMatchObject({
      answer: { kind: "unsolved", why: "signIn" },
    });
  });
});
