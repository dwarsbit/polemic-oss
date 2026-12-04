/**
 * The assistant's memory in Polemic: the account's notes about you, about Polemic and about
 * the open project, as `Conversation` reads them (@scholarkit/assistant) and as the Memory card
 * of the settings changes them (@scholarkit/settings). Requests go through the account
 * (`account_memory`), so the desktop app's token never reaches the window.
 */

import type {
  AssistantMemory,
  MemoryContext,
  MemoryLevel,
} from "@scholarkit/assistant";
import type {
  MemoryClear,
  MemoryControls,
  MemoryState,
  MemoryValue,
} from "@scholarkit/settings";
import { t } from "@scholarkit/i18n";
import { accountMemory } from "@/lib/tauri";

/** A project in the account by its id, or a folder outside the account by the id kept for it. */
export interface MemoryPlace {
  project?: string;
  folder?: string;
}

export type PolemicMemory = Omit<AssistantMemory, "appName"> & MemoryControls;

async function call<T>(
  method: "GET" | "PUT" | "POST" | "DELETE",
  path: string,
  json?: unknown,
): Promise<T> {
  const answer = await accountMemory(method, path, json);
  if (answer.status >= 200 && answer.status < 300) return answer.body as T;
  const body = (answer.body ?? {}) as { message?: unknown };
  throw new Error(
    typeof body.message === "string" && body.message
      ? body.message
      : t("Couldn't save. Check your connection and try again."),
  );
}

function query(place: MemoryPlace, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({ ...extra, app: "polemic" });
  if (place.project) params.set("project", place.project);
  else if (place.folder) params.set("folder", place.folder);
  return params.toString();
}

/** The memory at `place`. */
export function memoryAt(place: MemoryPlace): PolemicMemory {
  const sent = { app: "polemic", ...place };
  return {
    project: Boolean(place.project || place.folder),
    load: () =>
      call<MemoryContext>("GET", `/api/assistant/memory/context?${query(place)}`),
    remember: async (level: MemoryLevel, note: string, replaces?: string) => {
      await call("POST", "/api/assistant/memory", {
        place: sent,
        level,
        note,
        ...(replaces ? { replaces } : {}),
      });
    },
    settings: () =>
      call<MemoryState>("GET", `/api/assistant/memory/settings?${query(place)}`),
    set: (which: "app" | "project", value: MemoryValue) =>
      call<MemoryState>("PUT", "/api/assistant/memory/settings", {
        place: sent,
        set: which,
        value,
      }),
    clear: async (what: MemoryClear) => {
      await call(
        "DELETE",
        `/api/assistant/memory?${query(what === "project" ? place : {}, { clear: what })}`,
      );
    },
  };
}

const FOLDERS = "polemic.memoryFolders";
const FOLDER_ID = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * The id a project folder outside the account goes by in memory. Kept with the app, one per
 * folder path, as links to the account are: the folder itself holds nothing of it. Null where
 * nothing can be kept.
 */
export function folderMemoryId(dir: string): string | null {
  try {
    const raw = localStorage.getItem(FOLDERS);
    const ids = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
    const known = ids[dir];
    if (typeof known === "string" && FOLDER_ID.test(known)) return known;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(FOLDERS, JSON.stringify({ ...ids, [dir]: id }));
    return id;
  } catch {
    return null;
  }
}
