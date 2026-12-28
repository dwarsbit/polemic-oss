// Where a formula has a value: nothing is divided by 0, and logarithms and roots get what they
// can work with.

import { evaluate } from "./evaluate.js";
import type { Condition } from "./task.js";
import { head, isBranch, names, parts, sameTree, type Tree } from "./tree.js";

export function conditionsOf(tree: Tree): Condition[] {
  const all: Condition[] = [];
  const add = (one: Tree, is: "NotEqual" | "Greater" | "GreaterEqual") => {
    if (names(one).length === 0) return;
    for (const factor of is === "NotEqual" ? factorsOf(one) : [one]) {
      if (names(factor).length === 0) continue;
      const own: Tree = [is, factor, 0];
      if (!all.some((other) => sameTree(other, own))) all.push(own);
    }
  };
  const visit = (at: Tree) => {
    if (!isBranch(at)) return;
    const [a, b] = parts(at);
    switch (at[0]) {
      case "Divide":
        add(b, "NotEqual");
        break;
      case "Power":
        if (
          typeof b === "number"
            ? b < 0
            : isBranch(b) && names(b).length === 0 && evaluate(b) < 0
        )
          add(a, "NotEqual");
        if (
          isBranch(b) &&
          b[0] === "Divide" &&
          typeof b[2] === "number" &&
          b[2] % 2 === 0
        )
          add(a, "GreaterEqual");
        break;
      case "Sqrt":
        add(a, "GreaterEqual");
        break;
      case "Ln":
      case "Log":
        add(a, "Greater");
        break;
      case "Tan":
      case "Sec":
        add(["Cos", a], "NotEqual");
        break;
      case "Cot":
      case "Csc":
        add(["Sin", a], "NotEqual");
        break;
      // What they sum or integrate over isn't free.
      case "Integrate":
      case "Sum":
      case "Product":
      case "Limit":
      case "D":
        return;
    }
    parts(at).forEach(visit);
  };
  visit(tree);
  return all.filter(
    (one) =>
      // x² + 1 is never 0, and more than 0 says more than not 0.
      !alwaysAbove(parts(one)[0]) &&
      !(
        head(one) !== "Greater" &&
        all.some((other) => sameTree(other, ["Greater", parts(one)[0], 0]))
      ),
  );
}

/** What has to be other than 0 for a product or a power to be. */
function factorsOf(tree: Tree): Tree[] {
  if (!isBranch(tree)) return [tree];
  const all = parts(tree);
  switch (tree[0]) {
    case "Multiply":
    case "Negate":
      return all.flatMap(factorsOf);
    case "Divide":
      return factorsOf(all[0]);
    case "Power":
      return all[0] === "ExponentialE" ? [] : factorsOf(all[0]);
    case "Sqrt":
      return factorsOf(all[0]);
  }
  return [tree];
}

/** Sums of squares and positive numbers, and powers of e: enough to leave out x² + 1 ≠ 0. */
function alwaysAbove(tree: Tree): boolean {
  if (typeof tree === "number") return tree > 0;
  if (tree === "Pi" || tree === "ExponentialE") return true;
  if (!isBranch(tree)) return false;
  const all = parts(tree);
  const notBelow = (one: Tree): boolean =>
    alwaysAbove(one) ||
    (isBranch(one) &&
      ((one[0] === "Power" && typeof one[2] === "number" && one[2] % 2 === 0) ||
        one[0] === "Abs" ||
        one[0] === "Sqrt" ||
        (one[0] === "Multiply" && parts(one).every(notBelow))));
  switch (tree[0]) {
    case "Add":
      return all.every(notBelow) && all.some(alwaysAbove);
    case "Multiply":
    case "Divide":
      return all.every(alwaysAbove);
    case "Power":
      return alwaysAbove(all[0]);
    case "Cosh":
      return true;
  }
  return false;
}
