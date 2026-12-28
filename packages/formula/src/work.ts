// Answers a task in three rounds: the engine in the browser, then the server, then by numbers.
// Each round checks what it found, and hands on what it can't finish.

import { attempt, box, easiest, fromEngine } from "./ce.js";
import { close, places, sameValue } from "./check.js";
import { compile, evaluate, type Values } from "./evaluate.js";
import { showEqual } from "./equal.js";
import {
  approxOf,
  asWritten,
  distinct,
  easy,
  partOfPi,
  solutions,
  solveByNumbers,
  solveEquation,
  solveInequality,
  solveSystem,
  systemAnswer,
} from "./solve.js";
import type { Answer, Reply, Task } from "./task.js";
import {
  fill,
  hasHead,
  head,
  isBranch,
  matrixOf,
  names,
  parts,
  rowsOf,
  sameTree,
  someTree,
  type Branch,
  type Tree,
} from "./tree.js";

/** The first round. Null hands the task on to the server. */
export function answerHere(given: Task): Answer | null {
  const task = withoutWork(given);
  switch (task.do) {
    case "calculate":
      return calculate(task.tree);
    case "simplify":
    case "expand":
    case "factor":
      return rewrite(task.do, task.tree);
    case "series":
      return seriesOf(task.tree, task.name);
    case "reduce":
      return reduced(task.tree);
    case "solve":
      return solveEquation(task.equation, task.name);
    case "system":
      return solveSystem(task.equations, task.names);
    case "inequality":
      return solveInequality(task.relation, task.name);
    case "ode":
      return solveOde(task);
    case "equal": {
      const answer = showEqual(task.left, task.right);
      return answer.is === null ? null : answer;
    }
  }
}

/** f'(x) = 0 with the derivative taken, so that what is left to solve is a plain equation. */
export function withoutWork(task: Task): Task {
  if (task.do === "solve") return { ...task, equation: worked(task.equation) };
  if (task.do === "inequality") return { ...task, relation: worked(task.relation) };
  if (task.do === "system") return { ...task, equations: task.equations.map(worked) };
  return task;
}

/** Derivatives, sums and the like taken wherever the engine can. */
export function worked(tree: Tree): Tree {
  if (!isBranch(tree)) return tree;
  if (!WORK.includes(tree[0]) && tree[0] !== "Call")
    return [tree[0], ...parts(tree).map(worked)];
  if (tree[0] === "Call" && tree[1] !== "\u2032") return tree;
  const answer = calculate(tree);
  return answer?.kind === "value" && !answer.plusC ? answer.tree : tree;
}

/** The second round: what the server sent, when it holds up. */
export function answerFrom(task: Task, reply: Reply): Answer | null {
  switch (task.do) {
    case "calculate":
    case "simplify":
    case "expand":
    case "factor":
      return reply.value === undefined ? null : valueAnswer(task.tree, [reply.value]);
    case "solve": {
      const found = (reply.solutions ?? []).map(([one]) => one);
      if (found.length === 0) return null;
      const whole = found.some((one) => names(one).includes("n")) ? "n" : null;
      const right = found.filter((one) =>
        holdsFor(task.equation, task.name, one, whole),
      );
      if (right.length === 0) return null;
      return solutions(task.name, whole ? right : distinctOrAll(right), {
        whole,
        checked: true,
      });
    }
    case "system":
      return systemAnswer(task.equations, task.names, reply.solutions ?? []);
    case "ode":
      return reply.value === undefined ? null : odeAnswer(task, reply.value);
    case "equal": {
      const own = showEqual(task.left, task.right);
      if (own.is !== null || reply.equal === undefined) return own;
      // The numbers agreed already, or there would have been an example.
      return { ...own, is: reply.equal ? true : null };
    }
    case "inequality":
    case "reduce":
    case "series":
      return null;
  }
}

/** The third round, by numbers alone. */
export function answerByNumbers(task: Task): Answer | null {
  switch (task.do) {
    case "solve":
      return solveByNumbers(task.equation, task.name);
    case "calculate": {
      const value = evaluate(task.tree);
      return names(task.tree).length > 0 || !Number.isFinite(value)
        ? null
        : {
            kind: "value",
            tree: task.tree,
            approx: value,
            plusC: false,
            same: true,
            checked: false,
          };
    }
    case "equal": {
      const own = showEqual(task.left, task.right);
      return own.is === null ? own : null;
    }
    default:
      return null;
  }
}

function holdsFor(
  equation: Tree,
  name: string,
  one: Tree,
  whole: string | null,
): boolean {
  const filled = fill(equation, { [name]: one });
  const over = names(filled);
  if (over.length === 0 || (whole && over.length === 1)) {
    const [left, right] = parts(filled).map(compile);
    const counts: Values[] = whole ? [0, 1, -1, 2].map((n) => ({ [whole]: n })) : [{}];
    return counts.every((values) => {
      const [a, b] = [left(values), right(values)];
      return Number.isFinite(a) && Number.isFinite(b) && close(a, b, 1e-7);
    });
  }
  return sameValue(parts(filled)[0], parts(filled)[1]) !== false;
}

const distinctOrAll = (all: Tree[]): Tree[] =>
  all.every((one) => Number.isFinite(evaluate(one))) ? distinct(all) : all;

const WORK = ["D", "Integrate", "Sum", "Product", "Limit"];

/** Whether something is left to do in an answer, such as an integral nobody could take. */
const unfinished = (tree: Tree): boolean => hasHead(tree, ...WORK);

/** An integral without bounds, on its own or with a number in front. */
export const isOpenIntegral = (tree: Tree): boolean =>
  someTree(tree, (at) => head(at) === "Integrate" && typeof parts(at)[1] === "string");

function calculate(tree: Tree): Answer | null {
  // (sin x)′ at 3: the derivative first, then the value.
  const plain = settleCalls(tree);
  if (!plain) return null;
  const boxed = attempt(() => box(plain));
  if (!boxed) return null;
  const value = attempt(() => boxed.evaluate());
  const found = [
    fromEngine(value),
    fromEngine(value && attempt(() => value.simplify())),
    ...(unfinished(plain) || hasHead(plain, "Matrix")
      ? // Sums to m only come out this way.
        [
          hasHead(plain, "Sum", "Product")
            ? fromEngine(attempt(() => boxed.simplify()))
            : null,
        ]
      : [fromEngine(attempt(() => boxed.simplify())), partOfPi(evaluate(plain))]),
  ];
  return valueAnswer(plain, found);
}

/** ["Call", "′", body, name, at] with the derivative worked out and the place filled in. */
export function settleCalls(tree: Tree): Tree | null {
  if (!isBranch(tree)) return tree;
  if (tree[0] === "Call" && tree[1] === "\u2032") {
    const body = fromEngine(attempt(() => box(tree[2]).evaluate()));
    if (!body || unfinished(body) || sameValue(body, tree[2]) === false) return null;
    return fill(body, { [tree[3] as string]: tree[4] });
  }
  const all = parts(tree).map(settleCalls);
  return all.some((one) => one === null) ? null : ([tree[0], ...all] as Branch);
}

/** The engine answers a matrix as a list of lists. */
const asMatrix = (tree: Tree | null): Tree | null =>
  head(tree ?? 0) === "List" && parts(tree!).every((row) => head(row) === "List")
    ? ["Matrix", tree!]
    : tree;

/** The easiest of the answers that hold up. */
function valueAnswer(tree: Tree, answers: (Tree | null)[]): Answer | null {
  const found = hasHead(tree, "Matrix") ? answers.map(asMatrix) : answers;
  const plusC = isOpenIntegral(tree);
  let checked = false;
  const right = found.filter((one): one is Tree => {
    if (one === null || unfinished(one)) return false;
    if (!plusC && names(one).some((name) => !names(tree).includes(name))) return false;
    const same = plusC ? integralFits(tree, one) : sameValue(one, tree);
    if (same) checked = true;
    return same !== false;
  });
  const easy = easiest(plusC ? right.map(withoutConstant) : right);
  if (easy === null) return null;
  const best = asWritten(easy, tree);
  return {
    kind: "value",
    tree: best,
    approx: hasHead(best, "Matrix") ? null : approxOf(best),
    plusC,
    same: sameTree(best, tree),
    checked,
  };
}

/** The highest power in a series. */
const ORDER = 6;

/** f(0) + f′(0)x + f″(0)x²/2 + …, when f has all of them. */
function seriesOf(tree: Tree, name: string): Answer | null {
  let slope: Tree | null = unfinished(tree) ? (settleCalls(tree) ?? null) : tree;
  const terms: Tree[] = [];
  for (let n = 0, below = 1; n <= ORDER; n++, below *= n) {
    if (slope === null || !Number.isFinite(evaluate(fill(slope, zeros(slope, name)))))
      return null;
    const at = easy(["Divide", fill(slope, { [name]: 0 }), below]);
    if (at !== 0)
      terms.push(n === 0 ? at : ["Multiply", at, n === 1 ? name : ["Power", name, n]]);
    const by: Tree = slope;
    slope = fromEngine(attempt(() => box(["D", by, name]).evaluate()));
    if (slope !== null && unfinished(slope)) return null;
  }
  const sum: Tree =
    terms.length === 0 ? 0 : terms.length === 1 ? terms[0] : ["Add", ...terms];
  return {
    kind: "value",
    tree: sum,
    approx: null,
    plusC: false,
    same: false,
    checked: true,
  };
}

/** Row by row: a 1 in front, and 0 above and below it. */
function reduced(matrix: Tree): Answer | null {
  if (head(matrix) !== "Matrix" || names(matrix).length > 0) return null;
  const rows = rowsOf(matrix).map((row) => row.map(easy));
  let top = 0;
  for (let c = 0; c < rows[0].length && top < rows.length; c++) {
    const from = rows.findIndex(
      (row, r) => r >= top && Math.abs(evaluate(row[c])) > 1e-12,
    );
    if (from < 0) continue;
    [rows[top], rows[from]] = [rows[from], rows[top]];
    const first = rows[top][c];
    rows[top] = rows[top].map((one) => easy(["Divide", one, first]));
    for (let r = 0; r < rows.length; r++) {
      const by = rows[r][c];
      if (r === top || by === 0) continue;
      rows[r] = rows[r].map((one, n) =>
        easy(["Add", one, ["Negate", ["Multiply", by, rows[top][n]]]]),
      );
    }
    top++;
  }
  const tree = matrixOf(rows);
  return {
    kind: "value",
    tree,
    approx: null,
    plusC: false,
    same: sameTree(tree, matrix),
    checked: true,
  };
}

/** 0 for the name itself, and some number for each of the others. */
const zeros = (tree: Tree, name: string): Record<string, Tree> =>
  Object.fromEntries(names(tree).map((one, n) => [one, one === name ? 0 : 1.3 + n]));

/** An integral without bounds holds when its slope is what was under the sign. */
export function integralFits(a: Tree, b: Tree): boolean | null {
  const by = openName(a) ?? openName(b);
  const slopes = by && slopesOf(a, b, by);
  return slopes ? sameValue(...slopes) : null;
}

/** Both slopes by a name: two integrals are the same but for a constant when these are. */
export function slopesOf(a: Tree, b: Tree, by: string): [Tree, Tree] | null {
  const [f, g] = [slopeOf(a, by), slopeOf(b, by)];
  return f === null || g === null ? null : [f, g];
}

/** The x in ∫ … dx, for the first integral without bounds. */
export function openName(tree: Tree): string | null {
  if (head(tree) === "Integrate" && typeof parts(tree)[1] === "string")
    return parts(tree)[1] as string;
  for (const part of parts(tree)) {
    const own = openName(part);
    if (own) return own;
  }
  return null;
}

/** The slope of a sum of integrals and other terms: of ∫ f it is f itself. */
function slopeOf(tree: Tree, by: string): Tree | null {
  const slopes = (head(tree) === "Add" ? parts(tree) : [tree]).map(
    (term): Tree | null => {
      // The + C is any number, and says nothing about the slope.
      if (!openName(term)) return names(term).includes(by) ? ["D", term, by] : 0;
      const inner = integralIn(term);
      return inner?.by === by ? inner.slope : null;
    },
  );
  return slopes.some((one) => one === null) ? null : ["Add", ...(slopes as Tree[])];
}

/** What an integral with a factor in front, or of an integral, has as its slope. */
function integralIn(term: Tree): { by: string; slope: Tree } | null {
  if (head(term) === "Integrate") {
    const [body, by] = parts(term);
    return typeof by === "string" && !unfinished(body) ? { by, slope: body } : null;
  }
  if (head(term) === "Negate" || head(term) === "Multiply" || head(term) === "Divide") {
    const all = parts(term);
    const at = all.findIndex((one) => hasHead(one, "Integrate"));
    const inner = at < 0 ? null : integralIn(all[at]);
    if (!inner || all.some((one, n) => n !== at && names(one).includes(inner.by)))
      return null;
    return {
      by: inner.by,
      slope: [head(term)!, ...all.map((one, n) => (n === at ? inner.slope : one))],
    };
  }
  return null;
}

/** x²/2 + 3 is x²/2: the constant is in the C. */
function withoutConstant(tree: Tree): Tree {
  if (head(tree) !== "Add") return tree;
  const kept = parts(tree).filter((one) => names(one).length > 0);
  return kept.length === 0 ? tree : kept.length === 1 ? kept[0] : ["Add", ...kept];
}

const REWRITE = {
  expand: "ExpandAll",
  factor: "Factor",
  simplify: "Simplify",
} as const;

function rewrite(how: keyof typeof REWRITE, tree: Tree): Answer | null {
  if (unfinished(tree)) return calculate(tree);
  const boxed = attempt(() => box(tree));
  if (!boxed) return null;
  if (how === "simplify") {
    const together = fromEngine(attempt(() => engineOf(boxed, "Together")));
    return valueAnswer(tree, [
      tree,
      fromEngine(attempt(() => boxed.simplify())),
      together && names(together).length ? easy(together) : together,
      names(tree).length === 0 ? partOfPi(evaluate(tree)) : null,
    ]);
  }
  const found = fromEngine(attempt(() => engineOf(boxed, REWRITE[how])));
  if (found === null || sameValue(found, tree) === false) return null;
  // Factoring 8 or expanding a number says nothing new.
  const answer = valueAnswer(tree, [found]);
  if (answer?.kind === "value" && how === "factor" && !isFactored(found)) return null;
  return answer;
}

type Boxed = ReturnType<typeof box>;
const engineOf = (one: Boxed, head: string): Boxed =>
  one.engine.box([head, one.json] as Parameters<Boxed["engine"]["box"]>[0]).evaluate();

/** Not a sum any more. The server may still find factors in one. */
const isFactored = (tree: Tree): boolean =>
  head(tree) !== "Add" || names(tree).length === 0;

type Ode = Extract<Task, { do: "ode" }>;

function solveOde(task: Ode): Answer | null {
  // A name nobody can type, so that y itself stays a letter to the engine.
  const own = "solutionOf";
  const at = (tree: Tree): Tree => {
    if (tree === task.of) return [own, task.by];
    if (!isBranch(tree)) return tree;
    if (tree[0] === "Prime") {
      let slope: Tree = [own, task.by];
      for (let n = 0; n < Number(tree[2]); n++) slope = ["D", slope, task.by];
      return slope;
    }
    return [tree[0], ...parts(tree).map(at)];
  };
  const found = attempt(() =>
    box(["DSolve", at(task.equation), own, task.by]).evaluate(),
  );
  const rows = found && attempt(() => found.json);
  if (!rows) return null;
  // It answers y = …, or a list of those.
  const one = JSON.stringify(rows).startsWith('["List"')
    ? (rows as unknown as unknown[])[1]
    : rows;
  const side =
    Array.isArray(one) && (one[0] === "Equal" || one[0] === "Rule") ? one[2] : one;
  const tree = fromEngine(attempt(() => found.engine.box(side as never)));
  if (tree === null) return null;
  const whole = task.given.length ? withGiven(task, easy(tree)) : easy(tree);
  return whole === null ? null : odeAnswer(task, whole);
}

/** The constants that y(0) = 3 and the like ask for. */
function withGiven(task: Ode, tree: Tree): Tree | null {
  const slopes = [tree];
  const nth = (times: number): Tree | null => {
    while (slopes.length <= times) {
      const next = fromEngine(
        attempt(() => box(["D", slopes[slopes.length - 1], task.by]).evaluate()),
      );
      if (next === null || unfinished(next)) return null;
      slopes.push(next);
    }
    return slopes[times];
  };
  const read = (at: Tree): Tree | null => {
    if (!isBranch(at)) return at;
    const [place, times] =
      at[0] === "Call"
        ? [at[2] as Tree, 0]
        : at[0] === "Prime"
          ? [at[3], Number(at[2])]
          : [];
    if (times !== undefined) {
      const f = nth(times);
      return f === null || place === undefined ? null : fill(f, { [task.by]: place });
    }
    const all = parts(at).map(read);
    return all.some((one) => one === null) ? null : ([at[0], ...all] as Branch);
  };
  const equations = task.given.map(read);
  const constants = names(tree).filter((name) => /^C_\d+$/.test(name));
  if (equations.some((one) => one === null)) return null;
  const answer =
    constants.length === 1 && equations.length === 1
      ? solveEquation(equations[0]!, constants[0])
      : solveSystem(equations as Tree[], constants);
  if (answer?.kind !== "solutions" || answer.found.length !== 1) return null;
  return easy(
    fill(
      tree,
      Object.fromEntries(constants.map((name, n) => [name, answer.found[0][n]])),
    ),
  );
}

/** Fills y and its slopes in, with any numbers for the constants. */
function odeAnswer(task: Ode, tree: Tree): Answer | null {
  const { of, by } = task;
  const constants = names(tree).filter(
    (name) => name !== by && !names(task.equation).includes(name),
  );
  const f = compile(tree);
  const nth = (times: number, values: Values): number => {
    if (times === 0) return f(values);
    const h = 0.02;
    const at = (x: number) => nth(times - 1, { ...values, [by]: x });
    const x = values[by];
    // Five points: what is left out is about h⁴.
    return (at(x - 2 * h) - 8 * at(x - h) + 8 * at(x + h) - at(x + 2 * h)) / (12 * h);
  };
  const read = (at: Tree, values: Values): Tree => {
    if (at === of) return f(values);
    if (!isBranch(at)) return at;
    if (at[0] === "Prime")
      return nth(
        Number(at[2]),
        at[3] === undefined || at[3] === by
          ? values
          : { ...values, [by]: evaluate(at[3], values) },
      );
    if (at[0] === "Call")
      return f({ ...values, [by]: evaluate(at[2] as Tree, values) });
    return [at[0], ...parts(at).map((one) => read(one, values))];
  };
  const over = [...new Set([by, ...constants, ...names(task.equation)])].filter(
    (name) => name !== of,
  );
  let seen = 0;
  for (const values of places(over, 10)) {
    for (const [n, one] of [task.equation, ...task.given].entries()) {
      const [a, b] = parts(one).map((side) => evaluate(read(side, values), values));
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      if (!close(a, b, 1e-3)) return null;
      if (n === 0) seen++;
    }
  }
  return { kind: "function", of, by, tree, checked: seen >= 2 };
}
