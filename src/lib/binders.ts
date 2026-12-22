/**
 * Citing from binders: the works in the binders of the Scholarkit
 * account, its own and those shared with it, through the Scholarkit
 * server (GET /api/lookup/binders/works): Binder's items, read on the
 * server. "Add from Sources…" adds them to the project's bibliography as
 * BibTeX, as it does papers from OpenAlex. Shapes follow `binderWork`
 * and `citableBinder` in @scholarkit/contracts.
 */

import { useSyncExternalStore } from "react";
import { lookup, type LookedUpWork } from "@/lib/paper-search";

/** A passage highlighted in a work: `514a`, and how it starts. */
export interface BinderPassage {
  ref: string;
  text: string;
}

/** A work in a binder. */
export type BinderWork = LookedUpWork & {
  binder: string;
  binderName: string;
  /** The item's file in the binder, which stays the same when it moves. */
  item: string;
  path: string;
  version: string;
  /** The passages highlighted in it, for a work with numbers of its own. */
  passages?: BinderPassage[];
};

/** A binder to cite from. */
export interface CitableBinder {
  id: string;
  name: string;
  owner: { id: string; name: string };
  shared: boolean;
  works: number;
}

// ---------- Settings ----------

/**
 * Whether "Add from Sources…" searches binders, and the binders it
 * leaves out. The same key and shape as Cursive and Binder, which in
 * the browser share this storage.
 */
const STORAGE = "scholarkit.binders";

export interface BinderChoice {
  on: boolean;
  off: string[];
}

function readChoice(): BinderChoice {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? "null");
    if (typeof value !== "object" || value === null) return { on: true, off: [] };
    const data = value as Partial<BinderChoice>;
    return {
      on: data.on !== false,
      off: Array.isArray(data.off)
        ? data.off.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return { on: true, off: [] };
  }
}

let choice: BinderChoice | null = null;
const listeners = new Set<() => void>();

export const binderChoice = (): BinderChoice => (choice ??= readChoice());

/** Turns searching binders on or off; the binders left out stay as they are. */
export function setBindersOn(on: boolean): void {
  choice = { ...readChoice(), on };
  try {
    localStorage.setItem(STORAGE, JSON.stringify(choice));
  } catch {
    // Storage is full or off: the choice lasts until the app closes.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The choice, kept up to date. */
export const useBinderChoice = (): BinderChoice =>
  useSyncExternalStore(subscribe, binderChoice);

// ---------- The server ----------

export async function citableBinders(): Promise<CitableBinder[]> {
  return (await lookup<{ binders: CitableBinder[] }>("/api/lookup/binders")).binders;
}

/**
 * The works in the binders Settings leaves on that match the words,
 * best first. Empty when binders are off.
 */
export async function searchBinders(q: string): Promise<BinderWork[]> {
  const current = binderChoice();
  if (!current.on || !q.trim()) return [];
  const params = new URLSearchParams({ q: q.trim() });
  if (current.off.length) {
    const on = (await citableBinders())
      .map((binder) => binder.id)
      .filter((id) => !current.off.includes(id));
    if (!on.length) return [];
    params.set("binders", on.join(","));
  }
  return (
    await lookup<{ works: BinderWork[] }>(
      `/api/lookup/binders/works?${params.toString()}`,
    )
  ).works;
}

/** Works grouped by their binder, in the order the best work of each came. */
export function byBinder(
  works: BinderWork[],
): { binder: string; name: string; works: BinderWork[] }[] {
  const groups = new Map<
    string,
    { binder: string; name: string; works: BinderWork[] }
  >();
  for (const work of works) {
    const group = groups.get(work.binder);
    if (group) group.works.push(work);
    else
      groups.set(work.binder, {
        binder: work.binder,
        name: work.binderName,
        works: [work],
      });
  }
  return [...groups.values()];
}
