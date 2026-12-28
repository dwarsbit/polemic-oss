// A formula as a tree: numbers, names and heads with their parts, such as ["Add", "x", 1]. The
// heads are Compute Engine's, kept to the ones in HEADS, so every part of the package, and the
// server, knows all it can meet.

export type Tree = number | string | Branch;
export type Branch = [head: string, ...parts: Tree[]];

/** The names that stand for a value of their own. */
export const CONSTANTS: Record<string, number> = {
  Pi: Math.PI,
  ExponentialE: Math.E,
  PositiveInfinity: Infinity,
  NegativeInfinity: -Infinity,
};

/** The functions of one number. */
export const FUNCTIONS = [
  "Sin",
  "Cos",
  "Tan",
  "Cot",
  "Sec",
  "Csc",
  "Arcsin",
  "Arccos",
  "Arctan",
  "Sinh",
  "Cosh",
  "Tanh",
  "Arsinh",
  "Arcosh",
  "Artanh",
  "Ln",
  "Abs",
  "Sqrt",
  "Factorial",
  "Floor",
  "Ceil",
  "Erf",
  "Gamma",
  "SinIntegral",
  "CosIntegral",
  "ExpIntegral",
] as const;

export const RELATIONS = [
  "Equal",
  "NotEqual",
  "Less",
  "LessEqual",
  "Greater",
  "GreaterEqual",
] as const;
export type Relation = (typeof RELATIONS)[number];

/** Every head a tree may have. The server accepts these and nothing else. */
export const HEADS = new Set<string>([
  ...FUNCTIONS,
  ...RELATIONS,
  ...["Add", "Multiply", "Divide", "Negate", "Power", "Root", "Log"],
  ...["Binomial", "GCD", "LCM", "Mod"],
  // A list of equations, and the ways to write several solutions.
  ...["List", "And", "Or"],
  ...["Matrix", "Determinant", "Inverse", "Transpose"],
  // Work to do. Bounds are ["Tuple", name, from, to].
  ...["D", "Integrate", "Limit", "Sum", "Product", "Tuple"],
  // Pieces, as ["Which", condition, value, …]. A last value without a condition is for the rest.
  "Which",
  // A place in the plane, on its own: a point, or a path when it holds a name.
  "Point",
  // y' in a differential equation, as ["Prime", "y", 1], and y(0) as ["Call", "y", 0].
  ...["Prime", "Call"],
]);

export const isBranch = (tree: Tree | undefined): tree is Branch => Array.isArray(tree);
export const head = (tree: Tree | undefined): string | null =>
  isBranch(tree) ? tree[0] : null;
export const parts = (tree: Tree): Tree[] =>
  isBranch(tree) ? (tree.slice(1) as Tree[]) : [];
export const isRelation = (tree: Tree): boolean =>
  RELATIONS.includes(head(tree) as Relation);

export function sameTree(a: Tree, b: Tree): boolean {
  if (!isBranch(a) || !isBranch(b)) return a === b;
  return a.length === b.length && a.every((part, n) => sameTree(part, b[n]));
}

/** The name a sum, a limit or an integral with bounds runs over, or null. */
function boundName(tree: Branch): string | null {
  const [kind, , over] = tree;
  if (kind === "Sum" || kind === "Product" || (kind === "Integrate" && isBranch(over)))
    return isBranch(over) && typeof over[1] === "string" ? over[1] : null;
  return kind === "Limit" && typeof over === "string" ? over : null;
}

/** The names in a formula that have no value of their own, in the order they are written. */
export function names(tree: Tree): string[] {
  const found = new Set<string>();
  const visit = (at: Tree, bound: string[]) => {
    if (typeof at === "string") {
      if (!(at in CONSTANTS) && at !== "ImaginaryUnit" && !bound.includes(at))
        found.add(at);
      return;
    }
    if (!isBranch(at)) return;
    if (at[0] === "Prime") {
      found.add(at[1] as string);
      return;
    }
    if (at[0] === "Call") {
      found.add(at[1] as string);
      for (const part of at.slice(2)) visit(part as Tree, bound);
      return;
    }
    const over = boundName(at);
    if (!over) {
      for (const part of parts(at)) visit(part, bound);
      return;
    }
    visit(at[1], [...bound, over]);
    // The bounds themselves stand outside: in a sum from 1 to n, n is free.
    if (at[0] === "Limit") visit(at[3], bound);
    else for (const part of parts(at[2]).slice(1)) visit(part, bound);
  };
  visit(tree, []);
  return [...found];
}

/** The name people mean when an equation has several. */
export function likeliest(all: string[]): string {
  for (const name of ["x", "y", "z", "t", "u", "v", "w", "n", "theta"])
    if (all.includes(name)) return name;
  return all[0];
}

/** The formula with trees in place of names. */
export function fill(tree: Tree, values: Record<string, Tree>): Tree {
  if (typeof tree === "string")
    return Object.hasOwn(values, tree) ? values[tree] : tree;
  if (!isBranch(tree)) return tree;
  if (tree[0] === "Prime") return tree;
  const over = boundName(tree);
  const inside = over && over in values ? { ...values } : values;
  if (over && over in values) delete inside[over];
  if (over && tree[0] !== "Limit") {
    const [, name, ...bounds] = tree[2] as Branch;
    return [
      tree[0],
      fill(tree[1], inside),
      ["Tuple", name, ...bounds.map((bound) => fill(bound, values))],
    ];
  }
  if (tree[0] === "Limit")
    return [
      "Limit",
      fill(tree[1], inside),
      tree[2],
      fill(tree[3], values),
      ...tree.slice(4),
    ] as Branch;
  if (tree[0] === "D" || tree[0] === "Integrate")
    // What it is taken over stays a name.
    return [tree[0], fill(tree[1], without(values, tree[2] as string)), tree[2]];
  if (tree[0] === "Call")
    return [
      "Call",
      tree[1],
      ...tree.slice(2).map((part) => fill(part as Tree, values)),
    ];
  return [tree[0], ...parts(tree).map((part) => fill(part, values))];
}

function without(values: Record<string, Tree>, name: string): Record<string, Tree> {
  if (!Object.hasOwn(values, name)) return values;
  const rest = { ...values };
  delete rest[name];
  return rest;
}

/** Each part changed from the inside out. */
export function mapTree(tree: Tree, change: (at: Tree) => Tree): Tree {
  if (!isBranch(tree)) return change(tree);
  return change([tree[0], ...parts(tree).map((part) => mapTree(part, change))]);
}

export function someTree(tree: Tree, test: (at: Tree) => boolean): boolean {
  return test(tree) || parts(tree).some((part) => someTree(part, test));
}

export const hasHead = (tree: Tree, ...heads: string[]): boolean =>
  someTree(tree, (at) => heads.includes(head(at) ?? ""));

/** The pieces of a function, each with where it holds; null for wherever no other does. */
export const piecesOf = (tree: Tree): Array<{ where: Tree | null; is: Tree }> => {
  const all = parts(tree);
  return Array.from({ length: Math.ceil(all.length / 2) }, (_, n) =>
    2 * n + 1 < all.length
      ? { where: all[2 * n], is: all[2 * n + 1] }
      : { where: null, is: all[2 * n] },
  );
};

/** The formula with only what its pieces are worth, and not where they hold. */
export function worthOf(tree: Tree): Tree {
  if (!isBranch(tree)) return tree;
  if (tree[0] === "Which")
    return ["Add", ...piecesOf(tree).map(({ is }) => worthOf(is))];
  return [tree[0], ...parts(tree).map(worthOf)];
}

/** a − b, for an equation with everything on one side. */
export const minus = (a: Tree, b: Tree): Tree =>
  b === 0 ? a : ["Add", a, ["Negate", b]];

export const isMatrix = (tree: Tree): boolean => head(tree) === "Matrix";
/** The rows of a matrix. */
export const rowsOf = (tree: Tree): Tree[][] => parts(parts(tree)[0]).map(parts);
export const matrixOf = (rows: Tree[][]): Tree => [
  "Matrix",
  ["List", ...rows.map((row): Branch => ["List", ...row])],
];

/** How many heads and leaves a formula has. */
export const sizeOf = (tree: Tree): number =>
  1 + parts(tree).reduce<number>((sum, part) => sum + sizeOf(part), 0);

/** The deepest formula taken from outside. */
const DEEPEST = 60;
const NAME = /^[A-Za-z]\w{0,30}$/;

/** A tree that comes from the server or a file, or null when it is anything else. */
export function readTree(value: unknown, depth = 0): Tree | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return NAME.test(value) ? value : null;
  if (!Array.isArray(value) || depth > DEEPEST || value.length > 200) return null;
  const [kind, ...rest] = value as unknown[];
  if (typeof kind !== "string" || !HEADS.has(kind)) return null;
  const all = rest.map((part) => readTree(part, depth + 1));
  return all.some((part) => part === null) ? null : [kind, ...(all as Tree[])];
}
