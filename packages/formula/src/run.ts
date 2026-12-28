// Works through a sheet from top to bottom. What a line defines or finds counts in every line
// below it, so a line waits while something it needs is still being worked out.

import type { Curve } from "./curve.js";
import type { Fitted } from "./fitting.js";
import type { Line } from "./line.js";
import { EMPTY, type Scope } from "./scope.js";
import { lineNumbers, type Block, type Sheet } from "./model.js";
import type { Solver } from "./solver.js";
import type { Answer, Task } from "./task.js";
import { evaluate } from "./evaluate.js";
import type { Shown } from "./plot.js";
import { alongOf } from "./runs.js";
import { names } from "./tree.js";
import type { Verdict } from "./verify.js";

export interface MathResult {
  kind: "math";
  /** Null while it is being read. */
  line: Line | null;
  answer: Answer | null;
  /** The answer is of an older version of the line, and a new one is on its way. */
  working: boolean;
}
export interface PlotResult extends Shown {
  kind: "plot";
}
export interface CheckResult {
  kind: "check";
  verdicts: Verdict[] | null;
  working: boolean;
}
export type Result = MathResult | PlotResult | CheckResult;
/** By the block's id. */
export type Results = ReadonlyMap<string, Result>;

type Cached<T> = { is: "working"; stop: () => void } | { is: "done"; value: T };

/** Most of what is kept, so that typing for hours doesn't fill the memory. */
const MOST_KEPT = 600;

/** Keeps what was worked out before, and starts what wasn't. */
class Store<T> {
  private kept = new Map<string, Cached<T>>();
  private wanted = new Set<string>();

  constructor(private readonly changed: () => void) {}

  get(key: string, work: (signal: AbortSignal) => Promise<T>, failed: T): T | null {
    this.wanted.add(key);
    const own = this.kept.get(key);
    if (own) return own.is === "done" ? own.value : null;
    const abort = new AbortController();
    this.kept.set(key, { is: "working", stop: () => abort.abort() });
    const done = (value: T) => {
      if (abort.signal.aborted) return;
      this.kept.set(key, { is: "done", value });
      this.changed();
    };
    work(abort.signal).then(done, () => done(failed));
    return null;
  }

  /** Whether it is known already: what came out can be null. */
  has(key: string): boolean {
    return this.kept.get(key)?.is === "done";
  }

  /** Stops the work that no line needs any more. */
  sweep() {
    for (const [key, own] of this.kept)
      if (own.is === "working" && !this.wanted.has(key)) {
        own.stop();
        this.kept.delete(key);
      }
    for (const key of this.kept.keys()) {
      if (this.kept.size <= MOST_KEPT) break;
      if (!this.wanted.has(key)) this.kept.delete(key);
    }
    this.wanted.clear();
  }

  forget(which: (value: T) => boolean) {
    for (const [key, own] of this.kept)
      if (own.is === "done" && which(own.value)) this.kept.delete(key);
  }

  stop() {
    for (const own of this.kept.values()) if (own.is === "working") own.stop();
  }
}

export class Runner {
  private sheet: Sheet | null = null;
  private results: Results = new Map();
  private queued = false;
  private closed = false;
  private readonly lines: Store<Line>;
  private readonly curves: Store<Curve>;
  private readonly answers: Store<Answer>;
  private readonly checks: Store<Verdict[]>;
  private readonly fits: Store<Fitted | null>;

  constructor(
    private readonly solver: Solver,
    private readonly show: (results: Results) => void,
  ) {
    const changed = () => this.soon();
    this.lines = new Store(changed);
    this.curves = new Store(changed);
    this.answers = new Store(changed);
    this.checks = new Store(changed);
    this.fits = new Store(changed);
  }

  update(sheet: Sheet) {
    this.sheet = sheet;
    this.soon();
  }

  /** Tries again what the server couldn't be reached for. */
  retry() {
    this.answers.forget((one) => one.kind === "unsolved" && one.why !== "cantTell");
    this.soon();
  }

  close() {
    this.closed = true;
    for (const store of this.stores) store.stop();
  }

  private get stores() {
    return [this.lines, this.curves, this.answers, this.checks, this.fits];
  }

  private soon() {
    if (this.queued || this.closed) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      if (this.closed || !this.sheet) return;
      this.results = this.walk(this.sheet);
      this.show(this.results);
    });
  }

  private walk(sheet: Sheet): Results {
    const numbers = lineNumbers(sheet.blocks);
    const results = new Map<string, Result>();
    let scope = EMPTY;
    /** The names that a line above may still give a value. */
    const pending = new Set<string>();
    /** A line above that isn't read yet could define anything. */
    let blind = false;

    for (const block of sheet.blocks) {
      if (block.kind === "text") continue;
      if (blind) {
        results.set(block.id, this.before(block));
        continue;
      }
      if (block.kind === "math") {
        const [result, own, waits] = this.math(block, scope, pending);
        results.set(block.id, result);
        if (!result.line) blind = true;
        if (own) scope = bind(scope, own, result.answer, numbers.get(block.id)!);
        for (const name of waits) pending.add(name);
      } else if (block.kind === "check") {
        const lines = JSON.stringify([block.lines, scope]);
        const used = scope;
        const verdicts = this.checks.get(
          lines,
          () => this.solver.check(block.lines, used),
          block.lines.map((): Verdict => ({ is: "unknown", tree: 0 })),
        );
        const old = this.results.get(block.id);
        results.set(block.id, {
          kind: "check",
          verdicts: verdicts ?? (old?.kind === "check" ? old.verdicts : null),
          working: !verdicts,
        });
      } else {
        const used = scope;
        const curves = block.curves.map((tex) =>
          this.curves.get(
            JSON.stringify([tex, scope]),
            () => this.solver.curve(tex, used),
            { kind: "problem", problem: { why: "unfinished" } },
          ),
        );
        const old = this.results.get(block.id);
        const last = old?.kind === "plot" ? old.curves : [];
        const { table } = block;
        const fitted = table?.fit
          ? this.fits.get(
              JSON.stringify([table, scope]),
              () => this.solver.fit(table, used),
              { kind: "none", open: [] },
            )
          : null;
        // Null is also what it says when there is nothing to fit.
        const isWorking =
          !!table?.fit && !this.fits.has(JSON.stringify([table, scope]));
        const from = block.of ? results.get(block.of) : null;
        results.set(block.id, {
          kind: "plot",
          curves: curves.map((one, n) => one ?? last[n] ?? null),
          fitted: isWorking && old?.kind === "plot" ? old.fitted : fitted,
          marks: from?.kind === "math" ? marksOf(from.answer, alongOf(curves)) : [],
        });
      }
    }
    for (const store of this.stores) store.sweep();
    return results;
  }

  private math(
    block: Extract<Block, { kind: "math" }>,
    scope: Scope,
    pending: Set<string>,
  ): [result: MathResult, line: Line | null, waits: string[]] {
    const old = this.results.get(block.id);
    const last = old?.kind === "math" ? old : null;
    const line = this.lines.get(
      JSON.stringify([block.tex, block.ask, scope]),
      () => this.solver.line(block.tex, scope, block.ask),
      { kind: "problem", problem: { why: "unfinished" } },
    );
    if (!line)
      return [
        {
          kind: "math",
          line: last?.line ?? null,
          answer: last?.answer ?? null,
          working: true,
        },
        null,
        [],
      ];
    const task = line.kind === "task" || line.kind === "defines" ? line.task : null;
    if (!task) return [{ kind: "math", line, answer: null, working: false }, line, []];
    const gives = givenBy(task);
    const waits =
      line.kind === "task" &&
      line.unknowns.some((name) => pending.has(name) && !(block.ask?.name === name));
    if (waits)
      return [
        { kind: "math", line, answer: last?.answer ?? null, working: true },
        line,
        gives,
      ];
    const answer = this.answers.get(
      JSON.stringify(task),
      (signal) => this.solver.answer(task, signal),
      { kind: "unsolved", why: "cantTell" },
    );
    if (answer) return [{ kind: "math", line, answer, working: false }, line, []];
    return [
      { kind: "math", line, answer: last?.answer ?? null, working: true },
      line.kind === "defines" ? line : null,
      line.kind === "defines" ? [] : gives,
    ];
  }

  /** What a block showed before, until the lines above it are read. */
  private before(block: Block): Result {
    const old = this.results.get(block.id);
    if (old) return old.kind === "plot" ? old : { ...old, working: true };
    if (block.kind === "plot")
      return { kind: "plot", curves: block.curves.map(() => null), marks: [] };
    if (block.kind === "check") return { kind: "check", verdicts: null, working: true };
    return { kind: "math", line: null, answer: null, working: true };
  }
}

/** The names an answer can give a value to. */
function givenBy(task: Task): string[] {
  switch (task.do) {
    case "solve":
      return [task.name];
    case "system":
      return task.names;
    case "ode":
      return [task.of];
    default:
      return [];
  }
}

/** What counts in the lines below: a definition, or the only solution of an equation. */
function bind(scope: Scope, line: Line, answer: Answer | null, number: number): Scope {
  if (line.kind === "defines") {
    const { name, takes, tree } = line;
    const values = { ...scope.values };
    const functions = { ...scope.functions };
    delete values[name];
    delete functions[name];
    if (takes.length > 0) functions[name] = { takes, body: tree, line: number };
    // In its easiest form, when it has been worked out.
    else
      values[name] = {
        tree: answer?.kind === "value" ? answer.tree : tree,
        line: number,
        written: true,
      };
    return { functions, values };
  }
  if (answer?.kind === "function")
    return {
      ...scope,
      functions: {
        ...scope.functions,
        [answer.of]: { takes: [answer.by], body: answer.tree, line: number },
      },
    };
  if (
    answer?.kind !== "solutions" ||
    answer.found.length !== 1 ||
    answer.whole ||
    answer.complex
  )
    return scope;
  const values = { ...scope.values };
  answer.names.forEach((name, n) => {
    const tree = answer.found[0][n];
    if (names(tree).length === 0) values[name] = { tree, line: number, written: false };
  });
  return { ...scope, values };
}

/** The real numbers that solve the line, to mark in its plot. */
function marksOf(answer: Answer | null, along: string | null): number[] {
  if (answer?.kind !== "solutions" || answer.complex) return [];
  // The points where two curves meet are solutions for x and y together.
  const at = answer.names.length === 1 ? 0 : answer.names.indexOf(along ?? "");
  if (at < 0) return [];
  const { whole } = answer;
  return answer.found
    .flatMap(({ [at]: one }) =>
      whole
        ? [-2, -1, 0, 1, 2].map((n) => evaluate(one, { [whole]: n }))
        : [evaluate(one)],
    )
    .filter(Number.isFinite)
    .slice(0, 40);
}
