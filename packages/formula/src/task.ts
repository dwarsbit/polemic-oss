// What can be asked, and what comes back. Both are plain data, so they cross to a worker and to
// the server as they are.

import type { ReadProblem } from "./read.js";
import type { Step } from "./steps.js";
import type { Tree } from "./tree.js";

export type Task =
  /** What it is worth, in its easiest form: 7/12, 3√2, or the answer to an integral. */
  | { do: "calculate"; tree: Tree }
  | { do: "simplify" | "expand" | "factor"; tree: Tree }
  /** The first terms of its series around 0. */
  | { do: "series"; tree: Tree; name: string }
  /** A matrix in its reduced row echelon form. */
  | { do: "reduce"; tree: Tree }
  | { do: "solve"; equation: Tree; name: string }
  | { do: "system"; equations: Tree[]; names: string[] }
  | { do: "inequality"; relation: Tree; name: string }
  /** A differential equation for y as a function of x, with values such as y(0) = 3. */
  | { do: "ode"; equation: Tree; of: string; by: string; given: Tree[] }
  | { do: "equal"; left: Tree; right: Tree };

/** An end of a range on the number line, and whether it belongs to it. */
export interface End {
  at: Tree;
  in: boolean;
}
export type Range = [from: End, to: End];

export type Answer =
  | {
      kind: "value";
      tree: Tree;
      approx: number | null;
      /** An integral without bounds: any constant can be added. */
      plusC: boolean;
      /** It was already in its easiest form. */
      same: boolean;
      checked: boolean;
    }
  | {
      kind: "solutions";
      names: string[];
      /** Each solution holds a value for each name. */
      found: Tree[][];
      approx: (number | null)[][];
      /** The name in the solutions that stands for any whole number. */
      whole: string | null;
      /** There are none among the real numbers; these are the complex ones. */
      complex: boolean;
      /** Found by numbers alone, between these two. There can be more outside. */
      between: [number, number] | null;
      checked: boolean;
    }
  /** True for every value, or for none. */
  | { kind: "always"; is: boolean; holds: Condition[] }
  | { kind: "ranges"; name: string; ranges: Range[] }
  | { kind: "function"; of: string; by: string; tree: Tree; checked: boolean }
  | {
      kind: "equal";
      /** Null when it can't be told. */
      is: boolean | null;
      holds: Condition[];
      /** Values for which the two sides differ. */
      example: { values: Record<string, number>; left: number; right: number } | null;
      steps: Step[];
    }
  /** Nobody could work it out. */
  | { kind: "unsolved"; why: Unsolved };

/** Where a formula has a value, such as x ≠ 1 or sin x ≠ 0. */
export type Condition = Tree;

export type Unsolved =
  /** The engine in the browser and the server tried. */
  | "cantTell"
  /** It takes the server, which can't be reached. */
  | "offline"
  /** It takes the server, which works for people with an account. */
  | "signIn"
  | "busy";

/** What the server sends back: trees that are checked here before anyone sees them. */
export interface Reply {
  /** One tree for a value, one row for each solution of an equation or a system. */
  value?: Tree;
  solutions?: Tree[][];
  equal?: boolean;
  steps?: Step[];
}

export type LineProblem = ReadProblem;
