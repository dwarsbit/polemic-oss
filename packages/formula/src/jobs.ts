// What the worker does for the page. Compute Engine only ever loads in the worker.

import { readCurve } from "./curve";
import { sameValue } from "./check";
import { fitTable } from "./fitting";
import { readLine } from "./line";
import { RULES, stepsHere, type Step } from "./steps";
import type { Answer, Reply, Task } from "./task";
import { head, names, parts, type Tree } from "./tree";
import {
  answerByNumbers,
  answerFrom,
  answerHere,
  integralFits,
  isOpenIntegral,
} from "./work";
import { checkLines } from "./verify";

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
};
export type Jobs = typeof JOBS;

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
