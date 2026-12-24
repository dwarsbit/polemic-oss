/**
 * Editing the title, author or date as plain text (the visual editor's
 * title card, Document settings): the field shows the text with every
 * suggestion accepted, and what was typed there goes back into the
 * LaTeX, as a suggestion while Suggest is on.
 */

import { applyEdits, finalText, type SourceEdit } from "@/lib/changes";
import { suggestReplace, type SuggestResult } from "@/lib/suggest";

/** The text a title field shows for its LaTeX: suggestions accepted. */
export const titleFieldText = (source: string): string => finalText(source).text;

/** What `before` and `after` don't share: [from, to) of `before`
 *  becomes `insert`. With `words`, a replacement takes whole words. */
function changedPart(before: string, after: string, words: boolean) {
  const max = Math.min(before.length, after.length);
  let from = 0;
  while (from < max && before[from] === after[from]) from++;
  let tail = 0;
  while (
    tail < max - from &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail++;
  }
  if (words && before.length - tail > from && after.length - tail > from) {
    while (from > 0 && /\S/.test(before[from - 1])) from--;
    while (tail > 0 && /\S/.test(before[before.length - tail])) tail--;
  }
  return {
    from,
    to: before.length - tail,
    insert: after.slice(from, after.length - tail),
  };
}

/**
 * `source` (the LaTeX inside the braces) after its field was changed to
 * `text`. With an `author` the change is a suggestion of theirs, or
 * refused with a message; without one it changes the text, and leaves
 * the suggestions around it alone.
 */
export function editTitleText(
  source: string,
  text: string,
  author: string | null,
): { ok: true; source: string } | Extract<SuggestResult, { ok: false }> {
  const { text: before, map } = finalText(source);
  if (before === text) return { ok: true, source };
  const { from, to, insert } = changedPart(before, text, author !== null);
  const start = map.toSource(from);
  if (author !== null) {
    const end = to > from ? map.toSource(to - 1) + 1 : start;
    const result = suggestReplace(source, start, end, insert, author);
    return result.ok ? { ok: true, source: result.source } : result;
  }
  const edits: SourceEdit[] = [];
  for (let i = from; i < to; i++) {
    const at = map.toSource(i);
    const last = edits[edits.length - 1];
    if (last && last.to === at) last.to++;
    else edits.push({ from: at, to: at + 1, insert: "" });
  }
  if (edits.length === 0) edits.push({ from: start, to: start, insert });
  else edits[0].insert = insert;
  // Someone's added words that are all gone leave no empty suggestion.
  const edited = applyEdits(source, edits);
  return { ok: true, source: edited.replace(/\\added(?:\[[^\]]*\])?\{\}/g, "") };
}
