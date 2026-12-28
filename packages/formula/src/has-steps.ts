import type { Answer, Task } from "./task.js";
import { head } from "./tree.js";

/** Whether there may be steps, before anyone asks for them. */
export function hasSteps(task: Task, answer: Answer): "here" | "server" | null {
  if (answer.kind === "equal") return answer.steps.length > 1 ? "here" : null;
  if (task.do === "solve" && answer.kind === "solutions")
    return answer.between || answer.complex ? null : "here";
  if (task.do !== "calculate" || answer.kind !== "value") return null;
  if (head(task.tree) === "D") return "here";
  return head(task.tree) === "Integrate" ? "server" : null;
}
