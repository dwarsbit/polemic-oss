/**
 * Project-wide edit application for the active document (the same
 * handler pattern as editor-insert/editor-preamble). Planning lives
 * in label-index.ts; the handler applies the edits to the live
 * view as one undoable transaction.
 */

import type { SourceEdit } from "./label-index";

export interface ApplyEditsOptions {
  /** False keeps the change out of the editor's undo history (an edit
   *  spanning several files undoes through its own record instead). */
  addToHistory?: boolean;
  /** Keep the change its own undo step, never joined with typing
   *  right before or after it. */
  isolate?: boolean;
}

type ApplyEditsHandler = (
  edits: SourceEdit[],
  userEvent?: string,
  options?: ApplyEditsOptions,
) => boolean;

let handler: ApplyEditsHandler | null = null;

/** Called by the editor component to serve edit requests. */
export function setApplyEditsHandler(h: ApplyEditsHandler | null) {
  handler = h;
}

/**
 * Apply multiple edits to the open document in one transaction
 * (one undo step). Returns true when the document changed. No-op
 * when the editor is not mounted or an edit falls outside the doc.
 */
export function applyEditsInView(
  edits: SourceEdit[],
  userEvent?: string,
  options?: ApplyEditsOptions,
): boolean {
  return handler?.(edits, userEvent, options) ?? false;
}

/** Edits that could not be applied yet — no view was mounted. The
 *  editor flushes them when it mounts or reloads the document. */
let queued: SourceEdit[] | null = null;

/** Park edits for the editor to apply once it is ready. */
export function queueEditsForView(edits: SourceEdit[]): void {
  queued = edits;
}

/** Apply queued edits, if any; the editor calls this after it has
 *  mounted or resynchronized its document. */
export function flushQueuedEditsForView(): void {
  const edits = queued;
  queued = null;
  if (edits !== null && edits.length > 0) {
    applyEditsInView(edits, "input.fixLatex");
  }
}

type RemoteContentHandler = (content: string) => boolean;

let remoteContentHandler: RemoteContentHandler | null = null;
let visualRemoteHandler: RemoteContentHandler | null = null;

/** Called by the editor component to take in changes made elsewhere. */
export function setRemoteContentHandler(h: RemoteContentHandler | null) {
  remoteContentHandler = h;
}

/** Called by the Visual face, which takes in changes made elsewhere while it shows. */
export function setVisualRemoteHandler(h: RemoteContentHandler | null) {
  visualRemoteHandler = h;
}

/**
 * Bring a change of the open file made elsewhere (someone else's edit,
 * another program) into the editor that shows, as edits, so the cursor,
 * the selection and the undo history stay: the source editor, or the
 * Visual face. False when neither can; the caller reloads the file
 * instead.
 */
export function applyRemoteContent(content: string): boolean {
  return (
    (remoteContentHandler?.(content) ?? false) ||
    (visualRemoteHandler?.(content) ?? false)
  );
}

type HistoryHandler = (direction: "undo" | "redo") => boolean;

let historyHandler: HistoryHandler | null = null;

/** Called by the editor component to serve undo/redo requests. */
export function setHistoryHandler(h: HistoryHandler | null) {
  historyHandler = h;
}

/**
 * Undo or redo in the source editor's history from outside the editor
 * (e.g. Ctrl+Z right after an outline panel edit, focus still in the
 * panel). True when something changed; false when the editor is not
 * mounted or has nothing to take back.
 */
export function runEditorHistory(direction: "undo" | "redo"): boolean {
  return historyHandler?.(direction) ?? false;
}

/** Where the cursor is in the source editor, and what is selected. */
export interface CursorInfo {
  /** 1-based line of the cursor. */
  line: number;
  selection: {
    fromLine: number;
    toLine: number;
    text: string;
    /** Under the selection's end, in window coordinates, when it is on screen. */
    anchor?: { left: number; top: number };
  } | null;
}

let cursorReader: (() => CursorInfo | null) | null = null;

/** Called by the editor component to report its cursor. */
export function setCursorReader(reader: (() => CursorInfo | null) | null) {
  cursorReader = reader;
}

let visualCursorReader: (() => CursorInfo | null) | null = null;

/** The same for the Visual face, which has the say while it shows. */
export function setVisualCursorReader(reader: (() => CursorInfo | null) | null) {
  visualCursorReader = reader;
}

/** The cursor and selection of the face that shows; null when none is mounted. */
export function readCursor(): CursorInfo | null {
  return visualCursorReader?.() ?? cursorReader?.() ?? null;
}
