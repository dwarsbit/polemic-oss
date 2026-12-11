/**
 * Draft talk or poster in the open project: reads the main file (or the
 * paper a draft came from), asks the assistant's model once, and writes
 * the draft as a new main file next to the paper. Undo and Keep for the
 * banner a draft shows until the author keeps it.
 */

import { t } from "@scholarkit/i18n";
import { texPathsOf } from "@/lib/doc-structure";
import { currentText, writeFileEdits } from "@/lib/project-texts";
import { invalidateGitState } from "@/lib/query-client";
import { TEMPLATES } from "@/lib/templates";
import { writeProjectFile, type FileEntry } from "@/lib/tauri";
import { send, useAssistantStore } from "@/store/assistant";
import { usePreviewStore } from "@/store/preview";
import { useProjectStore } from "@/store/project";
import {
  draftMessages,
  draftOf,
  draftPath,
  posterFile,
  talkFile,
  type DraftOptions,
} from "./draft";
import { expandPaper, readPaper, type Paper } from "./paper";

/** The poster style our template ships, written next to a poster that needs it. */
export const POSTER_STYLE = "scholarkit-poster.sty";

function allFiles(entries: FileEntry[], out: string[] = []): string[] {
  for (const entry of entries) {
    if (entry.isDir) allFiles(entry.children, out);
    else out.push(entry.path);
  }
  return out;
}

/** The paper drafts start from: the main file, or the paper a drafted main file came from. */
export async function openPaper(): Promise<{
  path: string;
  paper: Paper;
  /** Its source with every \input in place. */
  source: string;
} | null> {
  const { mainFile, files } = useProjectStore.getState();
  if (mainFile === null) return null;
  const main = await currentText(mainFile);
  const path = (main !== null ? draftOf(main) : null) ?? mainFile;
  const source = await expandPaper(path, currentText, texPathsOf(files));
  return { path, paper: readPaper(source), source };
}

/** Drafts, writes and opens the draft; rejects with what went wrong. */
export async function runDraft(
  paperPath: string,
  paper: Paper,
  options: DraftOptions,
  signal: AbortSignal,
): Promise<void> {
  const reply = await send(draftMessages(paper, options), [], () => {}, signal);
  void useAssistantStore.getState().refreshUsage();
  if (signal.aborted) return;
  const result =
    options.kind === "talk"
      ? talkFile(reply.content, paper, paperPath, options)
      : posterFile(reply.content, paper, paperPath, options);
  if (result === null) {
    throw new Error(t("The answer had no draft in it. Try again."));
  }
  const store = useProjectStore.getState();
  const project = store.project;
  if (project === null) return;
  const files = allFiles(store.files);
  const path = draftPath(paperPath, options.kind, files);
  if (options.kind === "poster") {
    const dir = path.slice(0, path.lastIndexOf("/") + 1);
    if (!files.includes(dir + POSTER_STYLE)) {
      const style = TEMPLATES.find((one) => one.id === "poster")?.files.find(
        (file) => file.path === POSTER_STYLE,
      );
      if (style) await writeProjectFile(project.path, dir + POSTER_STYLE, style.text);
    }
  }
  await writeProjectFile(project.path, path, result.file);
  void invalidateGitState();
  await store.refreshFiles();
  await store.setMainFile(path);
  await store.openFile(path);
  void usePreviewStore.getState().compileNow();
}

/** Takes the draft away and makes the paper the main file again. */
export async function undoDraft(path: string, paperPath: string): Promise<void> {
  const store = useProjectStore.getState();
  await store.deleteEntry(path);
  if (allFiles(useProjectStore.getState().files).includes(paperPath)) {
    await store.setMainFile(paperPath);
    await store.openFile(paperPath);
    void usePreviewStore.getState().compileNow();
  }
}

/** Keeps the draft: the lines that say where it came from go. */
export async function keepTheDraft(path: string, text: string): Promise<void> {
  const edits: Array<{ from: number; to: number; insert: string }> = [];
  for (const match of text.matchAll(/^(% draft: |[ \t]*% from: ).*\n/gm)) {
    if (match[1] === "% draft: " && match.index !== 0) continue;
    edits.push({ from: match.index, to: match.index + match[0].length, insert: "" });
  }
  await writeFileEdits(path, text, edits, "input.keepDraft");
}
