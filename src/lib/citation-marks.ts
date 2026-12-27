/**
 * The citation check's marks in the code editor: a citation the check
 * flagged is underlined in its tone, and its line gets a bar at the left.
 * The panel sets them through the store; the editor shows those of the
 * open file. The key of a retracted work is marked as well, also without
 * the panel.
 */

import { StateEffect, StateField, type Range } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { create } from "zustand";

export interface CitationFlag {
  /** The \cite command, or one key in it or in a .bib file: [from, to). */
  from: number;
  to: number;
  tone: "bad" | "warn" | "gray";
  selected: boolean;
}

interface CitationFlags {
  /** By project file: what the panel flags. */
  flags: Record<string, CitationFlag[]>;
  setFlags: (flags: Record<string, CitationFlag[]>) => void;
  /** The keys of works with a notice, by project file. */
  keys: Record<string, CitationFlag[]>;
  setKeys: (keys: Record<string, CitationFlag[]>) => void;
}

export const useCitationFlags = create<CitationFlags>((set) => ({
  flags: {},
  setFlags: (flags) => set({ flags }),
  keys: {},
  setKeys: (keys) => set({ keys }),
}));

export const setCitationFlags = StateEffect.define<CitationFlag[]>();

function decorations(
  flags: CitationFlag[],
  length: number,
  lineStart: (at: number) => number,
) {
  const ranges: Range<Decoration>[] = [];
  const lines = new Map<number, CitationFlag>();
  for (const flag of flags) {
    if (flag.from >= flag.to || flag.to > length) continue;
    const line = lineStart(flag.from);
    const held = lines.get(line);
    // A line shows its worst citation.
    if (!held || rank(flag) > rank(held)) lines.set(line, flag);
    ranges.push(
      Decoration.mark({
        class: `cm-citation-flag cm-citation-flag-${flag.tone}${flag.selected ? " cm-citation-flag-selected" : ""}`,
      }).range(flag.from, flag.to),
    );
  }
  for (const [line, flag] of lines)
    ranges.push(
      Decoration.line({
        class: `cm-citation-line cm-citation-line-${flag.tone}`,
      }).range(line),
    );
  return Decoration.set(ranges, true);
}

const rank = (flag: CitationFlag) =>
  (flag.tone === "bad" ? 4 : flag.tone === "warn" ? 2 : 0) + (flag.selected ? 1 : 0);

export const citationFlagField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setCitationFlags))
        next = decorations(
          effect.value,
          tr.state.doc.length,
          (at) => tr.state.doc.lineAt(at).from,
        );
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});
