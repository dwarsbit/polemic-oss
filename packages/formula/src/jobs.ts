// What the worker does for the page. Compute Engine only ever loads in the worker.

import { readCurve } from "./curve.js";
import { sameValue } from "./check.js";
import { fitTable } from "./fitting.js";
import { readLine } from "./line.js";
import { RULES, stepsHere, type Step } from "./steps.js";
import type { Answer, Reply, Task } from "./task.js";
import { head, names, parts, type Tree } from "./tree.js";
import {
  answerByNumbers,
  answerFrom,
  answerHere,
  integralFits,
  isOpenIntegral,
} from "./work.js";
import { checkLines } from "./verify.js";
import { markWork, readable, sameAnswer, valueIn, workOut } from "./mark.js";
import { variants } from "./vary.js";
import type { Request, Response } from "./worker.js";

export const JOBS = {
  line: readLine,
  curve: readCurve,
  fit: fitTable,
  check: checkLines,
  here: answerHere,
  from: answerFrom,
  numbers: answerByNumbers,
  steps: stepsHere,
  stepsFrom,
  mark: markWork,
  workOut,
  same: sameAnswer,
  readable,
  value: valueIn,
  variants,
};
export type Jobs = typeof JOBS;

/** Does one job, in whatever kind of worker. */
export function answerTo({ id, job, with: given }: Request): Response {
  try {
    const run = JOBS[job] as (...all: unknown[]) => unknown;
    return { id, result: run(...given) };
  } catch (error) {
    return { id, error: String(error) };
  }
}

/** The steps the server sent, when each of them holds and they end at the answer. */
function stepsFrom(task: Task, answer: Answer, reply: Reply): Step[] | null {
  const steps = reply.steps ?? [];
  if (task.do !== "calculate" || answer.kind !== "value" || steps.length === 0)
    return null;
  if (isOpenIntegral(task.tree))
    return hold(task.tree, steps, answer.tree, integralFits) ? steps : null;
  // With bounds it is taken without them first, and then they are filled in.
  const [body, over] = parts(task.tree);
  const at = steps.findIndex((step) => step.rule === "fill-in-bounds");
  if (at < 1 || head(over) !== "Tuple") return null;
  const open: Tree = ["Integrate", body, parts(over)[0]];
  return hold(open, steps.slice(0, at), steps[at - 1].tree, integralFits) &&
    hold(task.tree, steps.slice(at), answer.tree, sameValue)
    ? steps
    : null;
}

/** Whether each step says the same as what was asked, and the last one the answer. */
function hold(
  asked: Tree,
  steps: Step[],
  answer: Tree,
  same: (a: Tree, b: Tree) => boolean | null,
): boolean {
  const last = steps[steps.length - 1].tree;
  const known = new Set(names(asked));
  const says = (tree: Tree) =>
    // After a substitution it is about u for a while.
    names(tree).every((name) => known.has(name)) ? same(asked, tree) : null;
  // Null means nobody can tell, which is as good as wrong at the end.
  return (
    steps.every((step) => RULES.includes(step.rule) && says(step.tree) !== false) &&
    same(last, answer) !== false &&
    same(asked, last) === true
  );
}
