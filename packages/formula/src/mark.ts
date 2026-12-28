// Marks a whole worked solution: what it starts from, each line, and whether it gets to the answer.
// Any right way counts. What can't be told is never called wrong.

import { sameValue } from "./check.js";
import { evaluate } from "./evaluate.js";
import { standAlone } from "./line.js";
import { definitionIn, ReadError, type ReadProblem } from "./read.js";
import type { Scope } from "./scope.js";
import { answerHere, worked } from "./work.js";
import { answerTex } from "./latex.js";
import { linearSteps } from "./poly.js";
import { stepsHere } from "./steps.js";
import type { Task } from "./task.js";
import {
  fill,
  hasHead,
  head,
  isBranch,
  isRelation,
  likeliest,
  mapTree,
  names,
  parts,
  sameTree,
  sizeOf,
  type Tree,
} from "./tree.js";
import { follows, type About, type Slip, type Verdict } from "./verify.js";
import { writeName, writeTex } from "./write.js";

/** What someone does with the formula they start from. */
export const GOALS = [
  "solve",
  "calculate",
  "simplify",
  "expand",
  "factor",
  "derive",
  "integrate",
] as const;
export type Goal = (typeof GOALS)[number];

export interface Exercise {
  /** What it starts from, as LaTeX. */
  from: string;
  goal: Goal;
  /** The letter it is about, as in “solve for x”. Empty where there is none, or several. */
  name: string;
  /** What other letters stand for, such as the formula W = … of an earlier part. */
  known?: string[];
}

export type LineMark =
  | { is: "empty" }
  | { is: "right"; rounded: boolean }
  /** It says what a new letter stands for, such as u = e^x. */
  | { is: "noted" }
  /** Nobody can tell. */
  | { is: "unknown" }
  | { is: "unread"; problem: ReadProblem }
  | {
      is: "wrong";
      why: "loses" | "adds";
      /** As LaTeX, such as x = 1. Null when it is about letters only. */
      value: string | null;
      slip: Slip;
      /** It has other answers, not only fewer. */
      both?: true;
      /** The line it doesn't follow from, from 0; −1 is what it starts from. */
      from: number;
    }
  /** An answer that came in on the way and doesn't fit what it starts from. */
  | { is: "wrong"; why: "extra"; value: string | null }
  | {
      is: "wrong";
      why: "differs";
      /** Where the two were compared: x = 1. */
      at: string | null;
      before: number;
      after: number;
      of: { row: number; column: number } | "slope" | null;
      from: number;
    }
  | {
      is: "wrong";
      why: "size";
      before: [number, number];
      after: [number, number];
      from: number;
    };

export interface MarkedWork {
  lines: LineMark[];
  /** Whether the last line is the answer. Null when nobody can tell. */
  reached: boolean | null;
  /** The last line says the same as the answer, but there is more to do. */
  unfinished: boolean;
  /** How many of several answers the last line has. */
  found: { right: number; of: number } | null;
  /** An integral without its + C. */
  noConstant: boolean;
}

const isStatement = (tree: Tree): boolean =>
  isRelation(tree) || ["And", "Or", "List"].includes(head(tree) ?? "");
const WORK = ["D", "Integrate", "Sum", "Product", "Limit", "Prime", "Call"];

/** What the letters stand for that are not in the question itself. */
class Letters {
  private scope: Scope = { functions: {}, values: {} };
  private stands: Record<string, Tree> = {};

  constructor(known: string[] = []) {
    for (const tex of known) this.define(tex);
  }

  /** Takes f(x) = … or W = … in; false when it is neither. */
  define(tex: string): boolean {
    const own = definitionIn(tex);
    if (!own) return false;
    const body = this.read(own.body);
    if (own.takes.length)
      this.scope = {
        ...this.scope,
        functions: {
          ...this.scope.functions,
          [own.name]: { takes: own.takes, body, line: 0 },
        },
      };
    else this.set(own.name, body);
    return true;
  }

  set(name: string, tree: Tree) {
    this.stands = { ...this.stands, [name]: this.filled(tree) };
  }

  has(name: string): boolean {
    return Object.hasOwn(this.stands, name);
  }

  read(tex: string): Tree {
    return this.filled(standAlone(tex, this.scope));
  }

  /** Letters filled in, also in W′ and in an integral over u. */
  private filled(tree: Tree): Tree {
    const bodyOf = (name: Tree): Tree | null =>
      typeof name !== "string"
        ? null
        : Object.hasOwn(this.stands, name)
          ? this.stands[name]
          : (this.scope.functions[name]?.body ?? null);
    const settled = mapTree(tree, (at) => {
      if (head(at) === "Prime") {
        const [name, times, by] = parts(at);
        const body = bodyOf(name);
        if (body === null || (by !== undefined && typeof by !== "string")) return at;
        const over = (by as string | undefined) ?? likeliest(names(body));
        if (over === undefined) return 0;
        return Array.from({ length: Number(times) }).reduce<Tree>(
          (f) => ["D", f, over],
          body,
        );
      }
      if (head(at) === "Integrate") {
        const [body, by] = parts(at);
        const inner = typeof by === "string" && this.has(by) ? this.stands[by] : null;
        const over = inner === null ? undefined : likeliest(names(inner));
        // ∫ f(u) du is ∫ f(u) u′ dx.
        if (inner !== null && over !== undefined)
          return [
            "Integrate",
            ["Multiply", fill(body, { [by as string]: inner }), slope(inner, over)],
            over,
          ];
      }
      return at;
    });
    return fill(settled, this.stands);
  }

  /** du = 2x dx, once u has a meaning: whether it is right. Null when it says something else. */
  differential(tex: string): boolean | null {
    const d = String.raw`(?:\\mathrm\{d\}|\\differentialD|d)\s*`;
    const found = new RegExp(
      String.raw`^${d}([a-z])\s*=\s*(.*?)(?:\\,|\\;|\\cdot|\s)*${d}([a-z])$`,
    ).exec(tex);
    if (!found || !this.has(found[1])) return null;
    const by = found[2].trim() ? this.read(found[2]) : 1;
    return sameValue(slope(this.stands[found[1]], found[3]), by);
  }
}

const slope = (tree: Tree, by: string): Tree => worked(["D", tree, by]);

/** Signs in front of a line that say only that it follows. */
const ARROWS =
  /^\s*(?:&|\\(?:Rightarrow|Leftrightarrow|Longrightarrow|Longleftrightarrow|iff|implies|therefore|to|rightarrow|quad|qquad|,|;|:|!)(?![a-zA-Z])|\s)+/;
const clean = (tex: string): string => tex.replace(ARROWS, "").trim();

/** d/dx x² + 3x can be about x² only, which is how textbooks mean it. */
function closelyRead(tex: string): string | null {
  const sign =
    /\\frac\s*\{\s*(?:d|\\mathrm\{d\})\s*\}\s*\{\s*(?:d|\\mathrm\{d\})\s*[a-z]\s*\}\s*(?!\s*(?:\(|\\left|\[))/g;
  let out = "";
  let at = 0;
  let changed = false;
  for (const found of tex.matchAll(sign)) {
    const start = found.index + found[0].length;
    if (start < at) continue;
    let depth = 0;
    let end = start;
    for (; end < tex.length; end++) {
      const one = tex[end];
      if ("({[".includes(one)) depth++;
      else if (")}]".includes(one)) {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0 && /[-+=<>]/.test(one) && end > start) break;
      else if (depth === 0 && tex.startsWith("\\frac{d}", end) && end > start) break;
      else if (depth === 0 && /^\\(?:cdot|times)(?![a-z])/.test(tex.slice(end))) break;
    }
    out += `${tex.slice(at, start)}\\left(${tex.slice(start, end)}\\right)`;
    at = end;
    changed = true;
  }
  return changed ? out + tex.slice(at) : null;
}

/** What it starts from: the formula, with d/dx or ∫ in front where that is the question. */
function startOf(exercise: Exercise, letters: Letters): Tree {
  const own = definitionIn(exercise.from);
  // f(x) = x³ − 3x, to take the derivative of: what it says of f holds in every line.
  if (own && exercise.goal !== "solve" && own.name !== exercise.name) {
    letters.define(exercise.from);
    return wrapped(letters.read(own.body), exercise);
  }
  return wrapped(letters.read(exercise.from), exercise);
}

function wrapped(tree: Tree, { goal, name }: Exercise): Tree {
  if (goal !== "derive" && goal !== "integrate") return tree;
  if (isStatement(tree) || hasHead(tree, "D", "Integrate")) return tree;
  const by = name || likeliest(names(tree)) || "x";
  return [goal === "derive" ? "D" : "Integrate", tree, by];
}

/** What the first line of the work shows. */
export function startTex(exercise: Exercise): string {
  if (exercise.goal !== "derive" && exercise.goal !== "integrate") return exercise.from;
  const own = definitionIn(exercise.from);
  const body = own && own.name !== exercise.name ? own.body : exercise.from;
  if (/\\int|\\frac\s*\{\s*(?:d|\\mathrm\{d\})/.test(body)) return body;
  const by = writeName(exercise.name || "x");
  return exercise.goal === "derive"
    ? `\\frac{\\mathrm{d}}{\\mathrm{d}${by}}\\left(${body}\\right)`
    : `\\int \\left(${body}\\right)\\,\\mathrm{d}${by}`.replace(
        /\\left\(([^+\-()]*)\\right\)/,
        "$1",
      );
}

interface Reading {
  tree: Tree;
  /** “= 2x + 3” goes on from the line above. */
  goesOn: boolean;
}

/** x₁ = 1, x₂ = 5 says x = 1 or x = 5. */
function numbered(tree: Tree, name: string): Tree {
  if (!name || head(tree) !== "List") return tree;
  const own = new RegExp(`^${name}_\\d$`);
  return parts(tree).every((one) => {
    const [left] = parts(one);
    return head(one) === "Equal" && typeof left === "string" && own.test(left);
  })
    ? ["Or", ...parts(tree).map((one): Tree => ["Equal", name, parts(one)[1]])]
    : tree;
}

const chainOf = (tree: Tree): Tree[] | null => {
  if (head(tree) === "Equal") return parts(tree);
  if (head(tree) !== "And" || !parts(tree).every((one) => head(one) === "Equal"))
    return null;
  const all = parts(tree).map(parts);
  // a = b = c, and not x = 1 and y = 2.
  return all.slice(1).every(([left], n) => sameTree(left, all[n][1]))
    ? [all[0][0], ...all.map(([, right]) => right)]
    : null;
};

/** Whether a line says all there is to say. */
function isDone(tree: Tree, answer: Tree, { goal, name }: Exercise): boolean {
  if (hasHead(tree, ...WORK)) return false;
  if (goal === "solve") {
    const alone = (one: Tree): boolean => {
      if (["Or", "And", "List"].includes(head(one) ?? ""))
        return parts(one).every(alone);
      if (!isRelation(one)) return false;
      const [left, right] = parts(one);
      const is = (side: Tree, other: Tree) =>
        typeof side === "string" &&
        (!name || side === name) &&
        !names(other).includes(side) &&
        (!!name || names(other).length === 0);
      return is(left, right) || (head(one) !== "Equal" && is(right, left));
    };
    return alone(tree);
  }
  if (goal === "factor") return factorsIn(tree) >= factorsIn(answer);
  if (goal === "expand") return !hasProductOfSums(tree);
  if (goal === "derive" || goal === "integrate") return true;
  return sizeOf(tree) <= 2 * sizeOf(answer) + 4;
}

function factorsIn(tree: Tree): number {
  if (names(tree).length === 0) return 0;
  switch (head(tree)) {
    case "Negate":
      return factorsIn(parts(tree)[0]);
    case "Multiply":
      return parts(tree).reduce<number>((sum, one) => sum + factorsIn(one), 0);
    case "Power": {
      const [base, times] = parts(tree);
      return typeof times === "number" ? times * factorsIn(base) : 1;
    }
    default:
      return 1;
  }
}

const hasProductOfSums = (tree: Tree): boolean =>
  (head(tree) === "Multiply" || head(tree) === "Power"
    ? parts(tree).some((one) => head(one) === "Add" && names(one).length > 0)
    : false) || parts(tree).some(hasProductOfSums);

/** Where an answer can come in that has to be checked at the end. */
const canLetIn = (tree: Tree, name: string): boolean => {
  if (!isBranch(tree)) return false;
  const own = parts(tree);
  const holds = (one: Tree) => names(one).includes(name);
  if (["Sqrt", "Root", "Ln", "Log", "Abs", "Tan"].includes(tree[0]) && own.some(holds))
    return true;
  if (tree[0] === "Divide" && holds(own[1])) return true;
  if (tree[0] === "Power" && typeof own[1] !== "number" && holds(own[0])) return true;
  return own.some((one) => canLetIn(one, name));
};

/** One line, once it is read and compared. */
interface Seen {
  line: number;
  tree: Tree;
}

export function markWork(
  exercise: Exercise,
  answerTeX: string,
  lines: string[],
): MarkedWork {
  const letters = new Letters(exercise.known);
  const start = startOf(exercise, letters);
  const answer = letters.read(answerTeX);
  const { goal, name } = exercise;
  const about: About = name ? { name } : {};
  // Where the answer leaves out what is below 0, that letter is a length, a time or the like.
  if (
    goal === "solve" &&
    follows(start, answer, false, about).is !== "right" &&
    follows(start, answer, false, { ...about, positive: true }).is === "right"
  )
    about.positive = true;
  const compare = (a: Tree, b: Tree): Verdict => follows(a, b, false, about);

  const own = new Set([...names(start), ...names(answer), name]);
  const others = [...own].some((one) => one && one !== name);
  const last = lines.reduce((found, tex, n) => (tex.trim() ? n : found), -1);

  /** The lines that hold so far, the latest last. */
  let right: Seen[] = [{ line: -1, tree: start }];
  /** The line above, right or not. */
  let above: Seen = right[0];
  /** Lines that let an answer in, with what it was. */
  let extras: Array<{ line: number; value: string | null; soft: boolean }> = [];
  let ended: Seen | null = null;

  const valueOf = (verdict: Extract<Verdict, { is: "loses" | "adds" }>) =>
    others && names(start).length > 1
      ? null
      : `${writeName(verdict.name)}=${writeTex(verdict.value)}`;

  const wrong = (verdict: Verdict, from: number): LineMark => {
    switch (verdict.is) {
      case "loses":
      case "adds":
        return {
          is: "wrong",
          why: verdict.is,
          value: valueOf(verdict),
          slip: verdict.slip,
          ...(verdict.both ? { both: true } : {}),
          from,
        };
      case "differs": {
        const at = Object.entries(verdict.values);
        return {
          is: "wrong",
          why: "differs",
          at: at.length
            ? at.map(([one, value]) => `${writeName(one)}=${value}`).join(",\\;")
            : null,
          before: verdict.before,
          after: verdict.after,
          of: verdict.of,
          from,
        };
      }
      case "resized":
        return {
          is: "wrong",
          why: "size",
          before: verdict.before,
          after: verdict.after,
          from,
        };
      default:
        return { is: "unknown" };
    }
  };

  const accept = (seen: Seen, rounded = false): LineMark => {
    right = [...right.slice(0, 1), ...right.slice(1).slice(-4), seen];
    above = seen;
    ended = seen;
    return { is: "right", rounded };
  };

  /** Compares with the line above, and then with the other lines that hold. */
  const judge = (seen: Seen): LineMark => {
    if (isForeign(seen.tree)) return { is: "unknown" };
    const first = compare(above.tree, seen.tree);
    if (first.is === "right") {
      // It only holds as far as the line above did.
      if (!right.includes(above)) {
        above = seen;
        ended = seen;
        return { is: "right", rounded: first.rounded };
      }
      return accept(seen, first.rounded);
    }
    let told: { verdict: Verdict; from: number } | null =
      first.is === "unknown" ? null : { verdict: first, from: above.line };
    for (const earlier of [...right].reverse()) {
      if (earlier === above) continue;
      const verdict = compare(earlier.tree, seen.tree);
      if (verdict.is === "right") return accept(seen, verdict.rounded);
      if (verdict.is !== "unknown") told ??= { verdict, from: earlier.line };
    }
    const asAnswer = compare(answer, seen.tree);
    if (asAnswer.is === "right") return accept(seen, asAnswer.rounded);
    if (told?.verdict.is === "loses" && extras.length) {
      // What came in on the way may go again, as long as nothing else does.
      const whole = compare(start, seen.tree);
      if (whole.is === "adds") return accept(seen);
      if (whole.is === "loses") told = { verdict: whole, from: above.line };
    }
    if (told?.verdict.is === "adds" && right.includes(above)) {
      const before = right.find(({ line }) => line === told!.from)?.tree ?? above.tree;
      extras = [
        ...extras,
        {
          line: seen.line,
          value: valueOf(told.verdict),
          soft: canLetIn(before, told.verdict.name),
        },
      ];
      return accept(seen);
    }
    if (told) {
      above = seen;
      ended = seen;
      return wrong(told.verdict, told.from);
    }
    if (isStatement(seen.tree) === isStatement(start)) ended = seen;
    return { is: "unknown" };
  };

  /** A letter that nothing says the meaning of, as in x = (−b ± √D)/2a on its own. */
  const isForeign = (tree: Tree): boolean =>
    names(tree).some((one) => !own.has(one) && !/^(?:[CcKkmn]|C_\w)$/.test(one));

  /** a = b = c, where every side should be the same. */
  const chained = (sides: Tree[], line: number): LineMark | null => {
    for (const [n, side] of sides.slice(1).entries()) {
      if (isForeign(side) || isForeign(sides[n])) continue;
      const verdict = compare(sides[n], side);
      if (verdict.is === "right") continue;
      return wrong(verdict, line);
    }
    return null;
  };

  const markLine = (tex: string, line: number): LineMark => {
    if (!tex.trim()) return { is: "empty" };
    const goesOn = /^=/.test(clean(tex));
    const text = clean(clean(tex).replace(/^=/, ""));
    try {
      const step = letters.differential(text);
      if (step !== null)
        return step
          ? { is: "noted" }
          : {
              is: "unknown",
            };
      const marked = markTree({ tree: letters.read(text), goesOn }, line);
      const closer = marked.is === "wrong" ? closelyRead(text) : null;
      if (!closer) return marked;
      const before = { right, above, extras, ended };
      const again = markTree({ tree: letters.read(closer), goesOn }, line);
      if (again.is === "right") return again;
      ({ right, above, extras, ended } = before);
      return marked;
    } catch (error) {
      if (error instanceof ReadError) return { is: "unread", problem: error.problem };
      throw error;
    }
  };

  const markTree = ({ tree: read, goesOn }: Reading, line: number): LineMark => {
    let tree = numbered(read, name);
    // A new letter, or several: u = e^x, or a = 1, b = −6, c = 5.
    const sides = chainOf(tree);
    const news = (
      sides
        ? [["Equal", sides[0], sides[1]] as Tree]
        : ["List", "And"].includes(head(tree) ?? "")
          ? parts(tree)
          : [tree]
    ).map((one) => {
      const [left, body] = parts(one);
      return head(one) === "Equal" &&
        typeof left === "string" &&
        !own.has(left) &&
        !names(body).includes(left) &&
        left !== "ExponentialE" &&
        left !== "Pi"
        ? { left, body }
        : null;
    });
    const value = !isStatement(start);
    if (value && sides) {
      const [left, ...rest] = sides;
      // y′ = 2x, or F = x² + C: what is right of it is the work.
      const label =
        head(left) === "Prime" ||
        head(left) === "Call" ||
        (typeof left === "string" && !names(start).includes(left) && names(left)[0]);
      const claims = label ? rest : sides;
      const off = chained(claims, line);
      if (off) {
        above = { line, tree: claims[claims.length - 1] };
        ended = above;
        return off;
      }
      const end = claims[claims.length - 1];
      const before = { right, above, ended };
      const as = compare(above.tree, end);
      if (as.is === "right") return judge({ line, tree: end });
      if (label && news[0] && line !== last) {
        letters.set(news[0].left, news[0].body);
        return { is: "noted" };
      }
      const marked = judge({ line, tree: end });
      if (marked.is === "right" || label) return marked;
      // Something worked out on the side, such as (x²)′ = 2x.
      ({ right, above, ended } = before);
      return { is: "right", rounded: false };
    }
    if (!value && news.every((one) => one !== null)) {
      if (sides && sides.length > 2) {
        const off = chained(sides.slice(1), line);
        if (off) return off;
        letters.set(news[0]!.left, news[0]!.body);
      } else for (const one of news) letters.set(one!.left, one!.body);
      return { is: "noted" };
    }
    // “= 5” under x = 2 + 3.
    if (!value && goesOn && !isStatement(tree) && head(above.tree) === "Equal")
      tree = ["Equal", parts(above.tree)[0], tree];

    if (!value && isStatement(tree)) {
      // 36 − 20 = 16, worked out on the side.
      if (sides && names(tree).length === 0)
        return chained(sides, line) ?? { is: "right", rounded: false };
      if (sides && sides.length > 2 && typeof sides[0] === "string") {
        // x = 6/2 = 3
        const off = chained(sides.slice(1), line);
        if (off) return off;
        tree = ["Equal", sides[0], sides[sides.length - 1]];
      }
      const before = { right, above, extras, ended };
      const marked = judge({ line, tree });
      if (marked.is === "right" || !sides) return marked;
      const slopes = hasHead(tree, "D");
      if (slopes || marked.is === "unknown") {
        const [left, body] = sides;
        const same = sameValue(worked(left), worked(body));
        // W′ = 60 − Q says something that holds everywhere, or doesn't.
        if (same === true || (same === false && slopes && names(body).includes(name))) {
          ({ right, above, extras, ended } = before);
          if (same) return { is: "right", rounded: false };
          return chained([worked(left), worked(body)], line) ?? marked;
        }
      }
      return marked;
    }
    return judge({ line, tree });
  };

  const marks = lines.map(markLine);

  let reached: boolean | null = false;
  let unfinished = false;
  let found: MarkedWork["found"] = null;
  let noConstant = false;
  const end = ended as Seen | null;
  if (end) {
    const open = goal === "integrate" && hasHead(start, "Integrate");
    const isOpen = open && typeof parts(start)[1] === "string";
    const verdict = compare(isOpen ? start : answer, end.tree);
    const done = isDone(end.tree, answer, exercise);
    reached = verdict.is === "right" ? done : verdict.is === "unknown" ? null : false;
    unfinished = verdict.is === "right" && !done;
    if (reached && isOpen)
      noConstant = !names(end.tree).some((one) => !names(start).includes(one));
    if (verdict.is === "adds" && extras.length && marks[end.line]?.is === "right") {
      const [first] = extras;
      const at = first.soft ? end.line : first.line;
      marks[at] = { is: "wrong", why: "extra", value: valueOf(verdict) };
    }
    const all = goal === "solve" && head(answer) === "Or" ? parts(answer) : [];
    if (all.length > 1 && done && isStatement(end.tree)) {
      const has = head(end.tree) === "Or" ? parts(end.tree) : [end.tree];
      found = {
        right: all.filter((one) =>
          has.some((mine) => compare(one, mine).is === "right"),
        ).length,
        of: all.length,
      };
    }
  }
  return { lines: marks, reached, unfinished, found, noConstant };
}

export type WorkedOut =
  | {
      is: "solved";
      /** What the first line shows. */
      start: string;
      answer: string;
      /** One way to get there, a line for each step, the answer last. */
      way: string[];
    }
  | { is: "unread"; problem: ReadProblem }
  /** The question doesn't fit the formula: an equation has no derivative. */
  | { is: "misfit" }
  /** Nothing solves it, or everything does. */
  | { is: "empty" }
  | { is: "unsolved" };

/** The answer to an exercise and one way to get there. */
export function workOut(exercise: Exercise): WorkedOut {
  let start: Tree;
  try {
    start = startOf(exercise, new Letters(exercise.known));
  } catch (error) {
    if (error instanceof ReadError) return { is: "unread", problem: error.problem };
    throw error;
  }
  const task = taskOf(start, exercise);
  if (!task) return { is: "misfit" };
  const answer = answerHere(task);
  if (!answer) return { is: "unsolved" };
  if (answer.kind === "always") return { is: "empty" };
  if (answer.kind === "solutions" && (answer.complex || answer.found.length === 0))
    return { is: "empty" };
  const written = answerTex(answer);
  if (!written) return { is: "unsolved" };
  const tex = spoken(written.exact);
  const [left, right] = head(start) === "Equal" ? parts(start) : [];
  const linear =
    exercise.goal === "solve" && left !== undefined && right !== undefined
      ? linearSteps(left, right, exercise.name)
      : null;
  const steps = (linear ?? (stepsHere(task, answer) ?? []).map(({ tree }) => tree)).map(
    (tree) => spoken(writeTex(tree)),
  );
  const bare = (one: string) => one.replace(/\s+/g, "");
  // Where it starts from is above the steps already, and the answer below them.
  const known = [writeTex(start), tex].map(bare);
  const way = [
    ...steps.filter((one, n) => !known.includes(bare(one)) && one !== steps[n - 1]),
    tex,
  ];
  // Only steps that hold up on their own are worth showing.
  const marked = markWork(exercise, tex, way);
  return {
    is: "solved",
    start: startTex(exercise),
    answer: tex,
    way: marked.lines.every((one) => one.is === "right" || one.is === "noted")
      ? way
      : [tex],
  };
}

/** The answer's own “or” is a word of one language; this sign reads back in all of them. */
const spoken = (tex: string): string =>
  tex
    .replace(/\\quad\\text\{or\}\\quad/g, "\\lor ")
    .replace(/\\operatorname\{or\}/g, "\\lor ");

function taskOf(start: Tree, { goal, name }: Exercise): Task | null {
  const statement = isStatement(start);
  if (goal === "solve") {
    if (!statement) return null;
    if (head(start) === "List" && parts(start).every((one) => head(one) === "Equal")) {
      const over = names(start);
      return over.length > 1
        ? { do: "system", equations: parts(start), names: [...over].sort() }
        : null;
    }
    const by = name || likeliest(names(start));
    if (!by || !names(start).includes(by)) return null;
    return head(start) === "Equal"
      ? { do: "solve", equation: start, name: by }
      : names(start).length === 1
        ? { do: "inequality", relation: start, name: by }
        : null;
  }
  if (statement) return null;
  return goal === "simplify" || goal === "expand" || goal === "factor"
    ? { do: goal, tree: start }
    : { do: "calculate", tree: start };
}

/** Whether two answers are the same: numbers, formulas, solutions or matrices. */
export function sameAnswer(right: string, given: string, name = ""): boolean | null {
  const letters = new Letters();
  try {
    const [a, b] = [right, given].map((tex) =>
      numbered(letters.read(clean(tex).replace(/^=/, "")), name),
    );
    // y = 2x and 2x are one answer.
    const bare = (tree: Tree, other: Tree): Tree => {
      const [left, body] = parts(tree);
      return head(tree) === "Equal" && typeof left === "string" && !isStatement(other)
        ? body
        : tree;
    };
    const compared = (about: About) => follows(bare(a, b), bare(b, a), false, about);
    const verdict = compared(name ? { name } : {});
    if (verdict.is === "right") return !verdict.rounded;
    if (verdict.is === "unknown") return null;
    // Other letters can be another way to write it.
    if ([...names(a)].sort().join() !== [...names(b)].sort().join()) return null;
    // T² = … gives T back when T is a time.
    const lengths = names(a).length > 1 && ["loses", "adds"].includes(verdict.is);
    return lengths && !["loses", "adds"].includes(compared({ positive: true }).is)
      ? null
      : false;
  } catch (error) {
    if (error instanceof ReadError) return null;
    throw error;
  }
}

/** Why a line can't be read; null when it can. */
export function readable(tex: string): ReadProblem | null {
  try {
    standAlone(clean(tex).replace(/^=/, ""), { functions: {}, values: {} });
    return null;
  } catch (error) {
    if (error instanceof ReadError) return error.problem;
    throw error;
  }
}

/** The number a formula comes to, for a question with numbers of its own. */
export function valueIn(tex: string): number | null {
  try {
    const value = evaluate(standAlone(tex, { functions: {}, values: {} }));
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
