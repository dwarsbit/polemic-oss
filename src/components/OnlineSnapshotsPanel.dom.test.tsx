// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { HistorySnapshot } from "@/lib/tauri";

/**
 * The server's snapshots of a shared project: the list, what changed
 * since one, and restoring it for everyone (owner and editors only).
 */

const server = {
  writable: true,
  snapshots: [] as HistorySnapshot[],
};
const order: string[] = [];

vi.mock("@/lib/tauri", () => ({
  shareHistory: vi.fn(async () => server.snapshots),
  shareInfo: vi.fn(async () => ({ writable: server.writable })),
  shareHistoryFiles: vi.fn(async (_dir: string, id: string) => ({
    snapshot: server.snapshots.find((s) => s.id === id),
    files: [{ path: "main.tex", text: "Hello.\n" }],
    assets: [],
  })),
  shareFolder: vi.fn(async () => [
    { path: "main.tex", kind: "text", text: "Hello.\n" },
    { path: "notes.tex", kind: "text", text: "Notes.\n" },
  ]),
  shareRestore: vi.fn(async () => {
    order.push("restore");
  }),
  shareTakeSnapshot: vi.fn(async () => {
    order.push("take");
  }),
  shareRenameSnapshot: vi.fn(async () => {}),
  shareDeleteSnapshot: vi.fn(async () => {}),
}));

vi.mock("@/store/link", () => {
  const state = {
    dir: "/home/ada/thesis",
    syncNow: vi.fn(async () => {
      order.push("sync");
    }),
  };
  const useLinkStore = (selector: (s: typeof state) => unknown) => selector(state);
  useLinkStore.getState = () => state;
  return { useLinkStore };
});

vi.mock("@/store/project", () => {
  const state = {
    project: { name: "Thesis", path: "/home/ada/thesis" },
    buffers: { "main.tex": "Hello again.\n" } as Record<string, string>,
    flushBuffers: vi.fn(async () => {
      order.push("save");
    }),
  };
  const useProjectStore = (selector: (s: typeof state) => unknown) => selector(state);
  useProjectStore.getState = () => state;
  return { useProjectStore };
});

import { OnlineSnapshotsPanel } from "@/components/OnlineSnapshotsPanel";
import * as tauri from "@/lib/tauri";
import { ContextMenuHost } from "@scholarkit/menu";

let root: Root | null = null;

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}

/** Settles until the changes have loaded: a fixed wait is too short on slow CI runners. */
async function loaded() {
  for (let i = 0; i < 100 && text().includes("Loading…"); i++) await settle();
}

async function render() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root!.render(
      <QueryClientProvider client={client}>
        <OnlineSnapshotsPanel label="Online snapshots" />
        <ContextMenuHost />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const text = () => document.body.textContent ?? "";
const buttons = (label: string) =>
  [...document.body.querySelectorAll("button")].filter(
    (b) => b.textContent?.trim() === label || b.title === label,
  );

async function click(target: HTMLButtonElement | undefined) {
  expect(target).toBeDefined();
  await act(async () => target!.click());
  await settle();
}

/** The entries of the menu behind the nth row's Options button. */
async function openOptions(row: number) {
  await click(buttons("Options")[row]);
  return [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')];
}

async function choose(row: number, label: string) {
  const item = (await openOptions(row)).find((i) => i.textContent?.trim() === label);
  expect(item).toBeDefined();
  await act(async () => item!.click());
  await settle();
}

function type(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
    input,
    value,
  );
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("OnlineSnapshotsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    order.length = 0;
    server.writable = true;
    server.snapshots = [
      { id: "s2", kind: "restore", size: 10, createdAt: "2026-11-07T12:00:00.000Z" },
      { id: "s1", kind: "hourly", size: 10, createdAt: "2026-11-07T10:00:00.000Z" },
    ];
  });
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
  });

  it("lists the snapshots and restores one for everyone, after syncing", async () => {
    await render();
    expect(text()).toContain("Before a restore");
    expect(text()).toContain("Automatic");
    await choose(1, "Restore…");
    expect(text()).toContain("The project as it is now is kept as a snapshot first");
    await click(buttons("Restore")[0]);
    expect(tauri.shareRestore).toHaveBeenCalledWith(
      "/home/ada/thesis",
      "s1",
      undefined,
    );
    // Saved changes go up first, and the restore comes down right after.
    expect(order).toEqual(["sync", "restore", "sync"]);
  });

  it("shows what changed since a snapshot, unsaved edits included, and restores a file", async () => {
    await render();
    await choose(1, "See changes");
    await loaded();
    expect(text()).toContain("main.tex");
    expect(text()).toContain("notes.tex");
    expect(text()).toContain("Hello again.");
    await click(buttons("Restore this file from the snapshot")[0]);
    expect(tauri.shareRestore).toHaveBeenCalledWith("/home/ada/thesis", "s1", [
      "main.tex",
    ]);
  });

  it("lets commenters look without restoring", async () => {
    server.writable = false;
    await render();
    expect(buttons("Take a snapshot")).toHaveLength(0);
    const labels = (await openOptions(0)).map((i) => i.textContent?.trim());
    expect(labels).toEqual(["See changes"]);
    await choose(0, "See changes");
    expect(buttons("Restore this file from the snapshot")).toHaveLength(0);
  });

  it("takes a snapshot under a name, once the edits are on the server", async () => {
    await render();
    await click(buttons("Take a snapshot")[0]);
    const input = document.querySelector<HTMLInputElement>("#snapshot-name")!;
    await act(async () => type(input, " Before the rewrite "));
    await click(buttons("Take snapshot")[0]);
    expect(tauri.shareTakeSnapshot).toHaveBeenCalledWith(
      "/home/ada/thesis",
      "Before the rewrite",
    );
    expect(order).toEqual(["save", "sync", "take"]);
    expect(document.querySelector("#snapshot-name")).toBeNull();
  });

  it("renames and deletes one, and doesn't delete what review links show", async () => {
    server.snapshots = [
      {
        id: "s3",
        kind: "manual",
        name: "Draft",
        size: 10,
        createdAt: "2026-11-07T13:00:00.000Z",
      },
      { id: "s2", kind: "published", size: 10, createdAt: "2026-11-07T12:00:00.000Z" },
    ];
    await render();
    await choose(0, "Rename");
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Name"]')!;
    expect(input.value).toBe("Draft");
    await act(async () => {
      type(input, "Sent");
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    await settle();
    expect(tauri.shareRenameSnapshot).toHaveBeenCalledTimes(1);
    expect(tauri.shareRenameSnapshot).toHaveBeenCalledWith(
      "/home/ada/thesis",
      "s3",
      "Sent",
    );

    await choose(0, "Delete…");
    expect(text()).toContain("Delete the snapshot “Draft”");
    await click(buttons("Delete")[0]);
    expect(tauri.shareDeleteSnapshot).toHaveBeenCalledWith("/home/ada/thesis", "s3");

    const labels = (await openOptions(1)).map((i) => i.textContent?.trim());
    expect(labels).toEqual(["See changes", "Restore…"]);
  });
});
