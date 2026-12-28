// What the lines above a line define.

import type { Tree } from "./tree.js";

/** What a name stands for. */
export interface Value {
  tree: Tree;
  /** The line it comes from, counted from 1. */
  line: number;
  /** Someone wrote k = 5. Otherwise it came out of an equation, and gives way to an unknown. */
  written: boolean;
}
export interface Scope {
  functions: Record<string, { takes: string[]; body: Tree; line: number }>;
  values: Record<string, Value>;
}
export const EMPTY: Scope = { functions: {}, values: {} };
