// Says where a formula holds as shortly as it goes: x ≠ 1 rather than x − 1 ≠ 0 and x² − 1 ≠ 0.

import { close, fits, places } from "./check.js";
import { compile, evaluate, rootsBetween } from "./evaluate.js";
import { rangeTree } from "./ranges.js";
import { solveEquation, solveInequality } from "./solve.js";
import type { Condition } from "./task.js";
import { head, names, parts, sameTree, type Tree } from "./tree.js";

export function plainly(conditions: Condition[]): Condition[] {
  const plain: Condition[] = [];
  const kept: Condition[] = [];
  const add = (all: Condition[], one: Condition) => {
    if (!all.some((other) => sameTree(other, one))) all.push(one);
  };
  for (const one of conditions) {
    const [tree] = parts(one);
    const [name, ...more] = names(tree);
    if (more.length > 0) {
      add(kept, one);
      continue;
    }
    if (head(one) === "NotEqual") {
      const answer = solveEquation(["Equal", tree, 0], name);
      if (answer?.kind === "always" && !answer.is) continue;
      if (answer?.kind !== "solutions" || answer.whole) add(kept, one);
      else if (!answer.complex)
        for (const [value] of answer.found) add(plain, ["NotEqual", name, value]);
      continue;
    }
    const answer = solveInequality(one, name);
    if (answer?.kind === "always" && answer.is) continue;
    if (answer?.kind === "ranges" && answer.ranges.length === 1)
      add(plain, rangeTree(name, answer.ranges[0]));
    else add(kept, one);
  }
  // x ≠ −1 says nothing new beside x > 0.
  const needed = plain.filter(
    (one) =>
      head(one) !== "NotEqual" ||
      plain
        .filter(
          (other) => head(other) !== "NotEqual" && names(other)[0] === names(one)[0],
        )
        .every((other) => within(other, evaluate(parts(one)[1]))),
  );
  // Nor does xy > 0 beside x > 0 and y > 0.
  const ranges = [...needed, ...kept].filter((one) => head(one) !== "NotEqual");
  const further = kept.filter((one) => {
    if (head(one) === "NotEqual") return true;
    const others = ranges.filter((other) => other !== one);
    const seen = [...places([...new Set(ranges.flatMap(names))])].filter((values) =>
      others.every((other) => fits(other, values)),
    );
    return seen.length < 2 || seen.some((values) => !fits(one, values));
  });
  return [...needed, ...withoutImplied(further)];
}

function within(range: Tree, at: number): boolean {
  const [a, b] = parts(range);
  switch (head(range)) {
    case "And":
      return within(a, at) && within(b, at);
    case "Greater":
    case "GreaterEqual":
      return at >= evaluate(b);
    default: {
      const [low, high] = [evaluate(a), evaluate(b)];
      return Number.isNaN(low) ? at <= high : at >= low;
    }
  }
}

/** Where sin 2x isn't 0, sin x and cos x aren't either. */
function withoutImplied(all: Condition[]): Condition[] {
  const zeros = all.map((one) => {
    const [name, ...more] = names(one);
    if (more.length > 0 || head(one) !== "NotEqual") return null;
    const f = compile(parts(one)[0]);
    return rootsBetween((x) => f({ [name]: x }), -7, 7, 2000);
  });
  const kept = all.map(() => true);
  // The one with the most zeros says the most.
  const order = all
    .map((_, n) => n)
    .sort((a, b) => (zeros[a]?.length ?? 0) - (zeros[b]?.length ?? 0));
  for (const n of order) {
    const own = zeros[n];
    if (!own) continue;
    const others = zeros.flatMap((one, m) =>
      m !== n && kept[m] && one && names(all[m])[0] === names(all[n])[0] ? one : [],
    );
    if (own.every((x) => others.some((y) => close(x, y, 1e-5)))) kept[n] = false;
  }
  return all.filter((_, n) => kept[n]);
}
