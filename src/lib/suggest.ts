/**
 * Suggest mode (@scholarkit/words/latex/suggest, shared with the server), with its refusals in
 * the reader's language.
 */

import { t } from "@scholarkit/i18n";
import * as shared from "@scholarkit/words/latex/suggest";

export type { SuggestOk } from "@scholarkit/words/latex/suggest";

export interface SuggestRefused {
  ok: false;
  message: string;
}

export type SuggestResult = shared.SuggestOk | SuggestRefused;

const MESSAGES: Record<shared.SuggestProblem, () => string> = {
  "nothing to insert": () => t("Nothing to insert."),
  "nothing to delete": () => t("Nothing to delete."),
  comment: () => t("Comments can't be suggested. Type \\% for a percent sign."),
  "deletes comment": () => t("Comments can't be suggested for deletion."),
  braces: () => t("That would unbalance the braces of a suggestion."),
  "inside math": () =>
    t("Can't suggest inside math. Select the whole formula to replace it."),
  "deletes inside math": () =>
    t("Can't suggest inside math. Select the whole formula to delete it."),
  "inside command": () => t("Can't suggest inside a command name."),
  "deletes part of command": () => t("Select whole commands to suggest deleting them."),
  "paragraph in replacement": () =>
    t("Can't add a paragraph break inside a replacement."),
  "paragraph in suggestion": () =>
    t("Can't add a paragraph break inside a suggestion."),
};

const said =
  <A extends unknown[]>(suggest: (...args: A) => shared.SuggestResult) =>
  (...args: A): SuggestResult => {
    const result = suggest(...args);
    return result.ok ? result : { ok: false, message: MESSAGES[result.problem]() };
  };

export const suggestInsert = said(shared.suggestInsert);
export const suggestDelete = said(shared.suggestDelete);
export const suggestDeleteChar = said(shared.suggestDeleteChar);
export const suggestReplace = said(shared.suggestReplace);
