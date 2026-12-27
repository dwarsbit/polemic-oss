// What one line of a sheet asks for, given what the lines above it define.

import { settleCalls } from "./work";
import { test } from "./evaluate";
import { definitionIn, ReadError, readTex, unfold, type ReadProblem } from "./read";
import { limitsOf } from "./limits";
import type { Ask } from "./model";
import type { Scope, Value } from "./scope";
import type { Task } from "./task";
import {
  fill,
  hasHead,
  head,
  isRelation,
  mapTree,
  minus,
  names,
  parts,
  piecesOf,
  rowsOf,
  type Tree,
} from "./tree";

export type Line =
  | { kind: "empty" }
  | { kind: "problem"; problem: ReadProblem }
  | {
      kind: "defines";
      name: string;
      takes: string[];
      tree: Tree;
      /** The value of k = 2·3, when there is something to work out. */
      task: Task | null;
    }
  | {
      kind: "task";
      task: Task;
      /** The line itself, with functions unfolded and values filled in. */
      tree: Tree;
      /** The names filled in from above. */
      used: string[];
      /** What else could be asked: the names to solve for. */
      unknowns: string[];
    }
  /** Nothing to work out, only something to look at in a plot. */
  | { kind: "drawn"; tree: Tree };

/** The name people mean when an equation has several. */
export function likeliest(all: string[]): string {
  for (const name of ["x", "y", "z", "t", "u", "v", "w", "n", "theta"])
    if (all.includes(name)) return name;
  return all[0];
}

export function readLine(tex: string, scope: Scope, ask: Ask | null = null): Line {
  try {
    return read(tex, scope, ask);
  } catch (error) {
    if (error instanceof ReadError) return { kind: "problem", problem: error.problem };
    throw error;
  }
}

/** A line as a tree of its own, with nothing from above left in it but free names. */
export function standAlone(tex: string, scope: Scope): Tree {
  const known = Object.fromEntries(
    Object.entries(scope.functions).map(([name, { takes }]) => [name, takes]),
  );
  const tree = readTex(tex, known);
  const whole = unfold(tree, scope.functions, fill);
  const settled = settleCalls(whole);
  if (settled === null) throw new ReadError({ why: "unsupported", what: "f'" });
  return settled;
}

function read(tex: string, scope: Scope, ask: Ask | null): Line {
  if (!tex.trim()) return { kind: "empty" };
  const defined = ask ? null : definitionIn(tex);
  if (defined) {
    const inner: Scope = {
      functions: Object.fromEntries(
        Object.entries(scope.functions).filter(([name]) => name !== defined.name),
      ),
      values: scope.values,
    };
    const body = standAlone(defined.body, inner);
    // T(t) = 40 asks when T is 40, once there is a T.
    const asks =
      !!scope.functions[defined.name] &&
      !defined.takes.some((name) => names(body).includes(name));
    if (
      !asks &&
      !names(body).includes(defined.name) &&
      (head(body) === "Matrix" || !hasHead(body, "Prime", "Or", "List"))
    ) {
      const tree = chosen(filled(body, written(scope), defined.takes).tree);
      return {
        kind: "defines",
        name: defined.name,
        takes: defined.takes,
        tree,
        task:
          defined.takes.length === 0 &&
          typeof tree !== "number" &&
          head(tree) !== "Matrix" &&
          head(tree) !== "Point" &&
          names(tree).length === 0
            ? { do: "calculate", tree }
            : null,
      };
    }
  }
  const tree = standAlone(tex, scope);
  return asked(tree, scope, ask);
}

const written = (scope: Scope): Record<string, Value> =>
  Object.fromEntries(Object.entries(scope.values).filter(([, one]) => one.written));

/** Fills values in, and those that they hold in turn. */
function filled(
  tree: Tree,
  values: Record<string, Value>,
  except: string[] = [],
): { tree: Tree; used: string[] } {
  const used = names(tree).filter((name) => values[name] && !except.includes(name));
  if (used.length === 0) return { tree, used };
  return {
    tree: fill(tree, Object.fromEntries(used.map((name) => [name, values[name].tree]))),
    used,
  };
}

function asked(plain: Tree, scope: Scope, ask: Ask | null): Line {
  if (hasHead(plain, "Prime")) return differential(plain, scope);
  const isAsking =
    isRelation(plain) || ["List", "And", "Or"].includes(head(plain) ?? "");
  const keep = ask?.name ? [ask.name] : [];
  let { tree, used } = filled(plain, written(scope), keep);
  // What an equation gave above fills in too, while there is still something to find out.
  const known = Object.fromEntries(
    Object.entries(scope.values).filter(([name]) => !keep.includes(name)),
  );
  const further = filled(tree, known);
  const calls = !ask || ask.do === "calculate";
  if (
    further.used.length > 0 &&
    (isAsking
      ? names(further.tree).length > 0
      : calls && !hasHead(plain, "D", "Integrate"))
  ) {
    tree = further.tree;
    used = [...used, ...further.used];
  }
  // |A| of a matrix is its determinant.
  tree = mapTree(tree, (at) =>
    head(at) === "Abs" && head(parts(at)[0]) === "Matrix"
      ? ["Determinant", parts(at)[0]]
      : at,
  );
  tree = chosen(tree);
  const unknowns = names(tree);
  // A point or a path, or a function in pieces that stays one: solving with those isn't there yet.
  if (head(tree) === "Point") return { kind: "drawn", tree };
  if (hasHead(tree, "Which")) {
    if (ask || isAsking || hasHead(tree, "D", "Integrate", "Sum", "Product", "Limit"))
      throw new ReadError({ why: "unsupported", what: "\\{" });
    return { kind: "drawn", tree };
  }
  const line = (task: Task): Line => ({ kind: "task", task, tree, used, unknowns });
  const name = ask?.name ?? likeliest(unknowns);

  if (head(tree) === "List") {
    const equations = parts(tree);
    if (equations.every((one) => head(one) === "Equal"))
      return line({
        do: "system",
        equations,
        names: systemNames(unknowns, equations.length),
      });
    if (isInPlane(tree)) return { kind: "drawn", tree };
    // Several inequalities hold together.
    if (equations.every(isRelation) && unknowns.length === 1)
      return line({ do: "inequality", relation: ["And", ...equations], name });
    throw new ReadError({ why: "unsupported", what: "\\{" });
  }
  if (head(tree) === "Equal") {
    const [left, right] = parts(tree);
    if (ask?.do === "equal" || unknowns.length === 0)
      return line({ do: "equal", left, right });
    return line({ do: "solve", equation: tree, name });
  }
  if (
    ask?.do === "determinant" ||
    ask?.do === "inverse" ||
    ask?.do === "reduce" ||
    ask?.do === "eigenvalues"
  ) {
    if (head(tree) !== "Matrix") throw new ReadError({ why: "unsupported", what: "" });
    if (ask.do === "reduce") return line({ do: "reduce", tree });
    if (ask.do === "inverse") return line({ do: "calculate", tree: ["Inverse", tree] });
    if (ask.do === "determinant")
      return line({ do: "calculate", tree: ["Determinant", tree] });
    return line({
      do: "solve",
      equation: ["Equal", eigenPolynomial(tree), 0],
      name: "lambda",
    });
  }
  if (isAsking) {
    if (isInPlane(tree)) return { kind: "drawn", tree };
    if (unknowns.length !== 1)
      throw new ReadError({ why: "unsupported", what: unknowns.length ? "<" : "" });
    return line({ do: "inequality", relation: tree, name });
  }
  switch (ask?.do) {
    case "derive":
      return line({ do: "calculate", tree: ["D", tree, name ?? "x"] });
    case "integrate":
      return line({ do: "calculate", tree: ["Integrate", tree, name ?? "x"] });
    case "series":
      return line({ do: "series", tree, name: name ?? "x" });
    case "simplify":
    case "expand":
    case "factor":
      return line({ do: ask.do, tree });
    case "calculate":
      return line({ do: "calculate", tree });
  }
  return line(
    unknowns.length > 0 &&
      !hasHead(tree, "D", "Integrate", "Sum", "Product", "Limit", "Matrix")
      ? { do: "simplify", tree }
      : { do: "calculate", tree },
  );
}

/** Inequalities about both x and y: part of a plane, and nothing to solve. */
const isInPlane = (tree: Tree): boolean =>
  ["x", "y"].every((name) => names(tree).includes(name)) && limitsOf(tree) !== null;

/** f(3) of a function in pieces is about one piece: the one that holds at 3. */
export function chosen(tree: Tree): Tree {
  return mapTree(tree, (at) => {
    if (head(at) !== "Which") return at;
    const all = piecesOf(at);
    if (all.some(({ where }) => where !== null && names(where).length > 0)) return at;
    const found = all.find(({ where }) => where === null || test(where)({}));
    // Outside all of them it has no value.
    if (!found) throw new ReadError({ why: "nowhere" });
    return found.is;
  });
}

/** What is 0 for an eigenvalue λ: the determinant of A − λI, along the first row. */
function eigenPolynomial(matrix: Tree): Tree {
  const rows = rowsOf(matrix);
  if (rows.length > 4 || rows.some((row) => row.length !== rows.length))
    throw new ReadError({ why: "unsupported", what: "" });
  return determinant(
    rows.map((row, r) =>
      row.map((one, c): Tree => (r === c ? minus(one, "lambda") : one)),
    ),
  );
}

function determinant(rows: Tree[][]): Tree {
  if (rows.length === 1) return rows[0][0];
  const terms = rows[0].flatMap((one, c): Tree[] => {
    if (one === 0) return [];
    const rest = determinant(rows.slice(1).map((row) => row.filter((_, n) => n !== c)));
    const term: Tree = ["Multiply", one, rest];
    return [c % 2 ? ["Negate", term] : term];
  });
  return terms.length === 0 ? 0 : terms.length === 1 ? terms[0] : ["Add", ...terms];
}

/** As many unknowns as there are equations, the likeliest first. */
function systemNames(all: string[], count: number): string[] {
  const left = [...all];
  const chosen: string[] = [];
  while (chosen.length < count && left.length > 0) {
    const next = likeliest(left);
    chosen.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return chosen.sort();
}

function differential(plain: Tree, scope: Scope): Line {
  const all = head(plain) === "List" ? parts(plain) : [plain];
  const isValue = (one: Tree) =>
    parts(one).some(
      (side) => head(side) === "Call" || (head(side) === "Prime" && isPlace(side)),
    );
  const equation = all.find((one) => !isValue(one));
  const given = all.filter((one) => one !== equation);
  if (!equation || head(equation) !== "Equal" || !given.every(isValue))
    throw new ReadError({ why: "unsupported", what: "y'" });
  const prime = findPrime(equation)!;
  const of = parts(prime)[0] as string;
  const { tree, used } = filled(equation, scope.values, [of, "x", "t"]);
  const others = names(tree).filter((name) => name !== of);
  const by =
    typeof parts(prime)[2] === "string"
      ? (parts(prime)[2] as string)
      : others.includes("x") || !others.includes("t")
        ? "x"
        : "t";
  return {
    kind: "task",
    task: { do: "ode", equation: tree, of, by, given },
    tree: plain,
    used,
    unknowns: [],
  };
}

/** y'(0) is about one place, y'(x) about all of them. */
const isPlace = (prime: Tree): boolean =>
  parts(prime)[2] !== undefined && typeof parts(prime)[2] !== "string";

function findPrime(tree: Tree): Tree | null {
  if (head(tree) === "Prime") return tree;
  for (const part of parts(tree)) {
    const found = findPrime(part);
    if (found) return found;
  }
  return null;
}
