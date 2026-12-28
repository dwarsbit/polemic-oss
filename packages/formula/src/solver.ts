// Answers what a sheet asks in three rounds: the worker, the server, and numbers alone.

import type { Curve } from "./curve.js";
import { Desk, openWorker, Stopped, type Port } from "./host.js";
import type { Fitted } from "./fitting.js";
import type { Line } from "./line.js";
import type { Scope } from "./scope.js";
import type { Ask, Table } from "./model.js";
import type { Step } from "./steps.js";
import type { Answer, Reply, Task, Unsolved } from "./task.js";
import { readTree, type Tree } from "./tree.js";
import type { Verdict } from "./verify.js";
import { hasSteps } from "./has-steps.js";

export interface Question {
  task: Task;
  /** Also how it is done, for an integral. */
  steps: boolean;
}

/** Why the server gave no reply. */
export class NoServer extends Error {
  constructor(readonly why: Exclude<Unsolved, "cantTell">) {
    super(why);
  }
}

/** Asks the server. What it sends is checked here, so it can be anything. */
export type AskServer = (question: Question, signal?: AbortSignal) => Promise<unknown>;

export interface Solver {
  line: (tex: string, scope: Scope, ask: Ask | null) => Promise<Line>;
  curve: (tex: string, scope: Scope) => Promise<Curve>;
  /** The curve through measured points; null while there is nothing to fit. */
  fit: (table: Table, scope: Scope) => Promise<Fitted | null>;
  check: (lines: string[], scope: Scope) => Promise<Verdict[]>;
  /** With `here` it asks nobody else, for an answer that nobody asked for yet. */
  answer: (task: Task, signal?: AbortSignal, here?: boolean) => Promise<Answer>;
  steps: (task: Task, answer: Answer) => Promise<Step[] | null>;
}

/** Null for an app without the server part. */
export function createSolver(
  server: AskServer | null,
  open: () => Port = openWorker,
): Solver {
  // Reading goes on while a hard one is being solved.
  const [reads, solves] = [new Desk(open), new Desk(open)];
  /** A round that fails or takes too long hands on to the next. */
  const round = <T>(run: Promise<T>): Promise<T | null> =>
    run.catch((error: unknown) => {
      if (error instanceof Stopped) throw error;
      return null;
    });

  return {
    line: (tex, scope, ask) => reads.run("line", [tex, scope, ask]),
    curve: (tex, scope) => reads.run("curve", [tex, scope]),
    fit: (table, scope) => reads.run("fit", [table, scope]),
    check: (lines, scope) => solves.run("check", [lines, scope], { limit: 20_000 }),

    async answer(task, signal, only = false) {
      const here = await round(solves.run("here", [task], { signal }));
      if (here) return here;
      if (only) return { kind: "unsolved", why: "cantTell" };
      let why: Unsolved = "cantTell";
      if (server && !HERE_ALONE.has(task.do))
        try {
          const reply = readReply(await server({ task, steps: false }, signal));
          const answer = await round(solves.run("from", [task, reply], { signal }));
          if (answer) return answer;
        } catch (error) {
          if (signal?.aborted) throw new Stopped();
          why = error instanceof NoServer ? error.why : "busy";
        }
      const numbers = await round(solves.run("numbers", [task], { signal }));
      return numbers ?? { kind: "unsolved", why };
    },

    async steps(task, answer) {
      const where = hasSteps(task, answer);
      if (where === "here") return round(solves.run("steps", [task, answer]));
      if (where !== "server" || !server) return null;
      const reply = readReply(await server({ task, steps: true }));
      return round(solves.run("stepsFrom", [task, answer, reply]));
    },
  };
}

/** What the server does no better. */
const HERE_ALONE = new Set<Task["do"]>(["inequality", "reduce", "series"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value.slice(0, 200) : [];

/** The trees in a reply; whatever isn't one is left out. */
export function readReply(value: unknown): Reply {
  if (!isRecord(value)) return {};
  const reply: Reply = {};
  const tree = readTree(value.value);
  if (tree !== null) reply.value = tree;
  if (Array.isArray(value.solutions))
    reply.solutions = list(value.solutions)
      .map((row) => list(row).map((one) => readTree(one)))
      .filter(
        (row): row is Tree[] => row.length > 0 && row.every((one) => one !== null),
      );
  if (typeof value.equal === "boolean") reply.equal = value.equal;
  if (Array.isArray(value.steps)) {
    const steps = list(value.steps).map((one): Step | null => {
      if (!isRecord(one) || typeof one.rule !== "string") return null;
      const at = readTree(one.tree);
      const over = list(one.with).map((part) => readTree(part));
      return at === null || over.some((part) => part === null)
        ? null
        : { tree: at, rule: one.rule as Step["rule"], with: over as Tree[] };
    });
    if (steps.every((one) => one !== null)) reply.steps = steps as Step[];
  }
  return reply;
}
