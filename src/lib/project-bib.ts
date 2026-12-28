/**
 * Copying a reference into the open project's bibliography: the one
 * operation every source (local .bib, later Zotero, lookup) shares.
 * The target is the chosen .bib or the project default
 * (bibliography.bib, the first .bib, or a new file at the root).
 */

import { flattenBibPaths, parseBibEntries, type BibEntry } from "./bib-entries";
import { applyEditsInView } from "./editor-edits";
import { invalidateGitState } from "./query-client";
import type { SourceEdit } from "./label-index";
import { readProjectFile, writeProjectFile, type FileEntry } from "./tauri";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";

export interface BibAppendResult {
  /** The project .bib the entry landed in. */
  target: string;
  /** True when the key already existed and nothing was written. */
  alreadyPresent: boolean;
}

/** A project file as it is now, unsaved changes included; empty when it can't be read. */
async function currentText(path: string): Promise<string> {
  const store = useProjectStore.getState();
  if (!store.project) return "";
  if (path === store.activeFile) return useEditorStore.getState().content;
  if (store.buffers[path] !== undefined) return store.buffers[path];
  try {
    return await readProjectFile(store.project.path, path);
  } catch {
    return "";
  }
}

/** Every entry of the project's .bib files. */
async function projectEntries(): Promise<BibEntry[]> {
  const entries: BibEntry[] = [];
  for (const path of flattenBibPaths(useProjectStore.getState().files))
    entries.push(...parseBibEntries(await currentText(path)).entries);
  return entries;
}

/** The project's .bib files with the keys each one defines. */
export const projectBibs = (): Promise<{ path: string; keys: string[] }[]> =>
  Promise.all(
    flattenBibPaths(useProjectStore.getState().files).map(async (path) => ({
      path,
      keys: parseBibEntries(await currentText(path)).entries.map((entry) => entry.key),
    })),
  );

/** The keys already defined in the project's .bib files. */
export const projectBibKeys = async (): Promise<string[]> =>
  (await projectEntries()).map((entry) => entry.key);

/** The entry with this key in the project's .bib files. */
export const projectBibEntry = async (key: string): Promise<BibEntry | null> =>
  (await projectEntries()).find((entry) => entry.key === key) ?? null;

/** The project's .tex files as they are now; first the one that is open. */
export async function projectTexFiles(): Promise<{ file: string; content: string }[]> {
  const { files, activeFile } = useProjectStore.getState();
  const paths: string[] = [];
  const walk = (entries: FileEntry[]) => {
    for (const entry of entries)
      if (entry.isDir) walk(entry.children);
      else if (/\.tex$/i.test(entry.path)) paths.push(entry.path);
  };
  walk(files);
  paths.sort((a, b) => Number(b === activeFile) - Number(a === activeFile));
  return Promise.all(
    paths.map(async (file) => ({ file, content: await currentText(file) })),
  );
}

/** Changes one project file: in the editor when it is open, so it can be undone. */
export async function editProjectFile(path: string, edit: SourceEdit): Promise<void> {
  const store = useProjectStore.getState();
  if (!store.project) return;
  if (path === store.activeFile) {
    applyEditsInView([edit]);
    return;
  }
  const base = await currentText(path);
  const next = base.slice(0, edit.from) + edit.insert + base.slice(edit.to);
  if (store.buffers[path] !== undefined) store.markDirty(path, next);
  else {
    await writeProjectFile(store.project.path, path, next);
    void invalidateGitState();
    await store.refreshFiles();
  }
  store.refreshDocMeta(path, next);
}

/**
 * Append one entry's raw BibTeX text to the project's bibliography.
 * Respects unsaved buffers and the active file (one undoable edit);
 * a brand-new bibliography.bib is created and the file tree
 * refreshed. Returns null when no project is open.
 */
export async function appendBibEntryToProject(
  raw: string,
  key: string,
  preferredTarget?: string,
): Promise<BibAppendResult | null> {
  const store = useProjectStore.getState();
  if (!store.project) return null;
  const projectBibs = flattenBibPaths(store.files);
  const target =
    (preferredTarget !== undefined && projectBibs.includes(preferredTarget)
      ? preferredTarget
      : undefined) ??
    projectBibs.find((path) => path === "bibliography.bib") ??
    projectBibs[0] ??
    "bibliography.bib";
  let base: string;
  if (target === store.activeFile) {
    base = useEditorStore.getState().content;
  } else if (store.buffers[target] !== undefined) {
    base = store.buffers[target];
  } else {
    try {
      base = await readProjectFile(store.project.path, target);
    } catch {
      base = "";
    }
  }
  if (parseBibEntries(base).entries.some((entry) => entry.key === key)) {
    return { target, alreadyPresent: true };
  }
  const insert = (base.length > 0 && !base.endsWith("\n") ? "\n\n" : "") + raw + "\n";
  if (target === store.activeFile) {
    applyEditsInView([{ from: base.length, to: base.length, insert }]);
  } else if (store.buffers[target] !== undefined) {
    store.markDirty(target, base + insert);
  } else {
    await writeProjectFile(store.project.path, target, base + insert);
    void invalidateGitState();
    // Also for a file that was there: the panels read their files again when the list is new.
    await store.refreshFiles();
  }
  store.refreshDocMeta(target, base + insert);
  return { target, alreadyPresent: false };
}
