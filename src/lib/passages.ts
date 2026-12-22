/**
 * Citing a passage by the numbers every edition has: 514a in Plato, 1103a14 in Aristotle. In
 * LaTeX the passage is the citation's note, `\parencite[514a]{plato1892}`, and biblatex prints
 * a classical work's short title in place of its author and year when the entry has a
 * `shorthand`: “Rep. 514a”.
 */

import { isScheme, schemeOf } from "@scholarkit/passages";
import { knownWork } from "@scholarkit/passages/works";
import { displayValue, type EntryDraft } from "@/lib/bib-entries";
import { searchBinders, type BinderPassage } from "@/lib/binders";
import { detectBiblatexStyle } from "@/lib/citation-preview";
import type { SourceEdit } from "@/lib/label-index";

// ---------- The entry ----------

type Entry = Pick<EntryDraft, "fields">;

/**
 * The biblatex styles that print a `shorthand` as “Rep. 514a”. The numeric ones print it in place
 * of the number, APA ignores it, and Chicago's and MLA's mix it with the author or the year:
 * they do without.
 */
const SHORT_TITLE_STYLES = /^(?:authoryear|authortitle|verbose)/;

const styleOf = (texTexts: string[]) => detectBiblatexStyle(texTexts)?.name ?? null;

/** A work's numbering and short title, as Binder gives them or its author and title say. */
interface Numbering {
  scheme: string;
  short: string;
}

function numberingOf(
  authors: string[],
  title: string,
  work: { numbering?: string; shorthand?: string } = {},
): Numbering | null {
  if (work.numbering === "pages") return null;
  if (work.numbering && isScheme(work.numbering))
    return { scheme: work.numbering, short: work.shorthand ?? "" };
  const known = knownWork(authors, title);
  return known ? { scheme: known.scheme, short: known.short } : null;
}

const valueOf = (draft: Entry, name: string) =>
  displayValue(
    draft.fields.find((field) => field.name.toLowerCase() === name)?.value ?? "",
  );

const authorsOf = (value: string) => value.split(/\s+and\s+/i).filter(Boolean);

/**
 * A new entry with what biblatex needs to cite its passages: `shorthand`, for the styles that
 * print it well, and `pagination`, so a section number gets no “p.”. Without biblatex, and for a
 * work cited by its pages, the entry as it is.
 */
export function withPassages(
  draft: EntryDraft,
  texTexts: string[],
  work: { numbering?: string; shorthand?: string } = {},
): EntryDraft {
  const style = styleOf(texTexts);
  if (style === null) return draft;
  const numbering = numberingOf(
    authorsOf(valueOf(draft, "author")),
    valueOf(draft, "title"),
    work,
  );
  if (!numbering) return draft;
  const has = (name: string) => valueOf(draft, name) !== "";
  const fields = [...draft.fields];
  if (numbering.short && SHORT_TITLE_STYLES.test(style) && !has("shorthand"))
    fields.push({ name: "shorthand", value: numbering.short });
  if (!has("pagination")) fields.push({ name: "pagination", value: "none" });
  return { ...draft, fields };
}

// ---------- The preamble ----------

/** Without it biblatex writes a comma: “Rep., 514a”. */
export const PASSAGE_LINE =
  "\\DeclareDelimFormat{postnotedelim}{\\iffieldundef{shorthand}{\\addcomma\\space}{\\addspace}}";

/**
 * Where the line goes that leaves the comma out: after the one that loads biblatex. Null when
 * no file loads it, or one sets `postnotedelim` already.
 */
export function planPassageLine(
  files: { file: string; content: string }[],
): { file: string; edit: SourceEdit } | null {
  if (files.some(({ content }) => /^[^%\n]*\{postnotedelim\}/m.test(content)))
    return null;
  for (const { file, content } of files) {
    const loads =
      /^[^%\n]*\\usepackage\s*(?:\[[^\]]*\])?\s*\{[^}]*\bbiblatex\b[^}]*\}[^\n]*/m.exec(
        content,
      );
    if (!loads) continue;
    const at = loads.index + loads[0].length;
    return { file, edit: { from: at, to: at, insert: `\n${PASSAGE_LINE}` } };
  }
  return null;
}

// ---------- While you type a citation ----------

/** The passage being typed: `\parencite[see][51|]{republic}` cites `republic`, from `51`. */
export function passageAt(
  before: string,
  after: string,
): { key: string; typed: string } | null {
  const open = /\\[A-Za-z]*cite[A-Za-z]*\*?(?:\[[^\][]*\])?\[([^\][{}]*)$/.exec(before);
  if (!open) return null;
  const rest = /^[^\][{}]*\]\{\s*([^},]+?)\s*\}/.exec(after);
  return rest ? { key: rest[1], typed: open[1] } : null;
}

/** An entry's passages highlighted in Binder, and the binder they are in. */
export interface Highlighted {
  title: string;
  binder: string;
  passages: BinderPassage[];
}

/** How long an answer is used again: typing a passage asks once. */
const FRESH_MS = 60_000;
const asked = new Map<string, { at: number; answer: Promise<Highlighted | null> }>();

async function askBinders(entry: Entry): Promise<Highlighted | null> {
  const title = valueOf(entry, "title");
  const authors = authorsOf(valueOf(entry, "author"));
  // A numbering you set yourself in Binder is known only there: a shorthand tells.
  if (!title || !(numberingOf(authors, title) || valueOf(entry, "shorthand")))
    return null;
  const family = (authors[0] ?? "").split(",")[0].trim();
  const works = await searchBinders(`${family} ${title}`);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const year = valueOf(entry, "year");
  const found = works
    .filter((work) => work.passages?.length && same(work.title, title))
    // The edition you cite, before another one of the same work.
    .sort((a, b) => Number(b.year === year) - Number(a.year === year))[0];
  return found?.passages
    ? { title: found.title, binder: found.binderName, passages: found.passages }
    : null;
}

/** The passages of an entry highlighted in Binder; null when there are none, or no account. */
export function highlightedPassages(entry: Entry): Promise<Highlighted | null> {
  const id = `${valueOf(entry, "author")}\n${valueOf(entry, "title")}\n${valueOf(entry, "year")}`;
  const known = asked.get(id);
  if (known && Date.now() - known.at < FRESH_MS) return known.answer;
  // Signed out or offline, there is just nothing to choose from.
  const answer = askBinders(entry).catch(() => null);
  asked.set(id, { at: Date.now(), answer });
  return answer;
}

/** A passage as LaTeX source has it: `518c--d`. */
export const latexPassage = (passage: string) => passage.replace(/–/g, "--");

/** An example of how an entry's passages print, for the offer to leave the comma out: “Rep. 514a”. */
export function printedExample(entry: Entry): {
  short: string;
  passage: string;
} | null {
  const short = valueOf(entry, "shorthand");
  const known = knownWork(authorsOf(valueOf(entry, "author")), valueOf(entry, "title"));
  return short
    ? { short, passage: known ? schemeOf(known.scheme).example : "12" }
    : null;
}
