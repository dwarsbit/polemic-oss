/**
 * Putting a symbol of the finder in the document, with the package it needs, and taking
 * both back.
 */

import { ensurePackages } from "./editor-figure";
import { insertAtCursor } from "./editor-insert";
import { planUsepackageRemoval } from "./packages";
import { carryOffset } from "./project-doc";
import { currentText, writeFileEdits } from "./project-texts";
import { flushPendingSerialize } from "./visual/pending-serialize";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";

/** Whether the source defines the command itself, so that a package would clash with it. */
export function definesCommand(doc: string, command: string): boolean {
  const name = command.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  return new RegExp(
    String.raw`\\(?:(?:new|renew|provide)command\*?\s*\{?\s*|DeclareMathOperator\*?\s*\{?\s*|DeclareRobustCommand\*?\s*\{?\s*|def\s*|let\s*)${name}(?![A-Za-z])`,
  ).test(doc);
}

/** A package that came along with a symbol. */
export interface AddedPackage {
  name: string;
  /** Takes the package and the symbol out again. */
  undo: () => Promise<void>;
}

/** The part of `text` that isn't in `before`, and what was there. */
function changed(before: string, text: string) {
  const shorter = Math.min(before.length, text.length);
  let start = 0;
  while (start < shorter && before[start] === text[start]) start++;
  let end = 0;
  while (
    end < shorter - start &&
    before[before.length - 1 - end] === text[text.length - 1 - end]
  ) {
    end++;
  }
  return {
    from: start,
    to: text.length - end,
    was: before.slice(start, before.length - end),
  };
}

/** Where `part` is in `text`, the closest to `offset`; null when it is gone. */
function nearest(text: string, part: string, offset: number): number | null {
  const before = text.lastIndexOf(part, offset);
  const after = text.indexOf(part, offset);
  if (before === -1 || after === -1)
    return before === after ? null : before + after + 1;
  return offset - before < after - offset ? before : after;
}

function sourceNow(): string {
  flushPendingSerialize();
  return useEditorStore.getState().content;
}

/** Puts a symbol at the cursor. Gives the package it brought along, if any. */
export async function insertSymbol({
  text,
  caret,
  package: name,
  asMath,
}: {
  text: string;
  /** Where the cursor goes in it; at the end when left out. */
  caret?: number;
  package?: string;
  /** It only works in math. */
  asMath: boolean;
}): Promise<AddedPackage | null> {
  const file = useProjectStore.getState().activeFile;
  const adding =
    name && !definesCommand(sourceNow(), text) ? ensurePackages([name]) : null;
  const before = sourceNow();
  insertAtCursor(text, caret, { asMath });
  const after = sourceNow();
  const packageFile = await adding;
  if (!name || !packageFile || file === null) return null;

  const undo = async () => {
    flushPendingSerialize();
    const now = await currentText(file);
    if (now !== null) {
      const { from, to, was } = changed(before, after);
      const start = nearest(now, after.slice(from, to), carryOffset(after, now, from));
      // Written over since then: what is there now stays.
      if (start !== null) {
        const edit = { from: start, to: start + to - from, insert: was };
        await writeFileEdits(file, now, [edit], "input.packages");
      }
    }
    const source = await currentText(packageFile);
    const removal = source === null ? null : planUsepackageRemoval(source, name);
    if (source !== null && removal !== null) {
      await writeFileEdits(packageFile, source, [removal], "input.packages");
    }
  };
  return { name, undo };
}
