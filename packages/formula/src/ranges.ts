import type { Range } from "./task.js";
import type { Tree } from "./tree.js";

/** A range as people write it: x ≤ −2, 1 < x < 3, or x = 2. */
export function rangeTree(name: string, [from, to]: Range): Tree {
  if (from.at === to.at) return ["Equal", name, from.at];
  const low: Tree = [from.in ? "LessEqual" : "Less", from.at, name];
  const high: Tree = [to.in ? "LessEqual" : "Less", name, to.at];
  if (from.at === "NegativeInfinity") return high;
  if (to.at === "PositiveInfinity")
    return [from.in ? "GreaterEqual" : "Greater", name, from.at];
  return ["And", low, high];
}
