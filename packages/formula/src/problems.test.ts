import { describe, expect, it } from "vitest";
import { answerTex } from "./latex.js";
import { readLine } from "./line.js";
import type { Ask } from "./model.js";
import { PROBLEMS } from "./problems.js";
import { EMPTY } from "./scope.js";
import type { Answer } from "./task.js";
import { answerByNumbers, answerFrom, answerHere } from "./work.js";
import { readTex } from "./read.js";

const say = (answer: Answer | null): string | null => {
  if (!answer) return null;
  if (answer.kind === "equal") return String(answer.is);
  if (answer.kind === "always") return answer.is ? "always" : "never";
  return answerTex(answer)!.exact;
};

export const taskOf = (tex: string, asked: string | null = null) => {
  const [what, name] = asked?.split(" ") ?? [];
  const ask = what ? ({ do: what, ...(name ? { name } : {}) } as Ask) : null;
  const line = readLine(tex, EMPTY, ask);
  if (line.kind !== "task") throw new Error(`${tex}: ${JSON.stringify(line)}`);
  return line.task;
};

describe("what students ask", () => {
  it.each(PROBLEMS)("%s, %s", { timeout: 20_000 }, (tex, ask, answer) => {
    expect(say(answerHere(taskOf(tex, ask)))).toBe(answer);
  });
});

describe("what the server answers", () => {
  const task = taskOf("\\frac{1}{\\cos(x)}", "integrate x");

  it("is taken when it holds", () => {
    const value = readTex("\\ln|\\tan(x)+\\frac{1}{\\cos(x)}|");
    expect(answerFrom(task, { value })).toMatchObject({ kind: "value", checked: true });
  });

  it("is dropped when it is wrong", () => {
    expect(answerFrom(task, { value: readTex("\\tan(x)") })).toBeNull();
    const solve = taskOf("\\ln(x)+\\ln(x-1)=\\ln(2)", "solve x");
    const answer = answerFrom(solve, { solutions: [[2], [-1]] });
    expect(say(answer)).toBe("x=2");
  });
});

describe("numbers alone", () => {
  it("finds what no formula says", () => {
    expect(say(answerByNumbers(taskOf("\\cos(x)=x", "solve x")))).toBe(
      "x\\approx 0.7391",
    );
    expect(say(answerByNumbers(taskOf("x e^x=1", "solve x")))).toBe("x\\approx 0.5671");
  });

  it("says where it looked when there is nothing", () => {
    expect(answerByNumbers(taskOf("e^x+\\cos(x)=-3", "solve x"))).toMatchObject({
      found: [],
      between: [-100, 100],
    });
  });
});
