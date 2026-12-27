/**
 * The reference check in Polemic: the entries of the project's .bib files,
 * as `@scholarkit/assistant` checks them, and what an entry becomes when the
 * person takes a DOI or a published version.
 */

import {
  familyName,
  isPreprint,
  type CheckedWork,
  type Proposal,
} from "@scholarkit/assistant";
import {
  parseBibEntries,
  planEntryEdits,
  type BibEntry,
  type EntryDraft,
} from "@/lib/bib-entries";
import { applyEdits, type SourceEdit } from "@/lib/changes";
import { field, plainOf } from "@/lib/citation-check";
import { extractCitePositions } from "@/lib/cite-refs";
import type { CitationFlag } from "@/lib/citation-marks";

/** An entry of a .bib file, as the check reads it. Its ID is its key. */
export interface EntryWork extends CheckedWork {
  file: string;
  entry: BibEntry;
  /** The entry as the file has it. */
  source: string;
}

const KINDS: Record<string, CheckedWork["kind"]> = {
  article: "article",
  inproceedings: "article",
  conference: "article",
  book: "book",
  collection: "book",
  incollection: "chapter",
  inbook: "chapter",
};

const ARXIV_ID = /(\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:v\d+)?/i;

/** The arXiv ID in an entry, however it says it. */
function arxivOf(entry: BibEntry): string {
  const eprint = field(entry, "eprint");
  const archive = field(entry, "archiveprefix", "eprinttype");
  if (eprint && (!archive || /arxiv/i.test(archive)))
    return ARXIV_ID.exec(eprint)?.[1] ?? "";
  // "arXiv preprint arXiv:1706.03762", as Google Scholar writes it, or its address.
  for (const value of ["journal", "howpublished", "note", "url"].map((name) =>
    field(entry, name),
  )) {
    const found = /arxiv(?:\.org\/(?:abs|pdf)\/|:\s*)(\S+)/i.exec(value);
    const id = found && ARXIV_ID.exec(found[1])?.[1];
    if (id) return id;
  }
  return "";
}

function doiOf(entry: BibEntry): string {
  const doi = (
    field(entry, "doi") ||
    (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(field(entry, "url"))
      ? field(entry, "url")
      : "")
  )
    .replace(/\\([_%&#])/g, "$1")
    .replace(/\s/g, "");
  return doi.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)/i, "");
}

const pmidOf = (entry: BibEntry) =>
  field(entry, "pmid") ||
  (/pubmed/i.test(field(entry, "eprinttype")) ? field(entry, "eprint") : "");

export function checkedEntry(entry: BibEntry, file = "", text = ""): EntryWork {
  const first =
    plainOf(field(entry, "author") || field(entry, "editor")).split(/\s+and\s+/i)[0] ??
    "";
  const author = familyName(first);
  const year = /\d{4}/.exec(field(entry, "year", "date"))?.[0] ?? "";
  const place = plainOf(field(entry, "journal", "journaltitle", "booktitle"));
  return {
    id: entry.key,
    label: entry.key,
    title: plainOf(field(entry, "title")),
    about: [author, year, place].filter(Boolean).join(" · "),
    author,
    year,
    // A working paper says what it is in its type, its series or a note.
    container:
      place ||
      [["institution", "howpublished"], ["type", "note"], ["series"], ["number"]]
        .map((names) => plainOf(field(entry, ...names)))
        .filter(Boolean)
        .join(", "),
    doi: doiOf(entry),
    arxiv: arxivOf(entry),
    pmid: pmidOf(entry),
    kind: KINDS[entry.type] ?? "",
    file,
    entry,
    source: text.slice(entry.from, entry.to),
  };
}

/** The entries of these files. LaTeX takes the first of two with one key, and so does this. */
export function entryWorks(bibs: { file: string; text: string }[]): EntryWork[] {
  const works = new Map<string, EntryWork>();
  for (const { file, text } of bibs)
    for (const entry of parseBibEntries(text).entries)
      if (!works.has(entry.key)) works.set(entry.key, checkedEntry(entry, file, text));
  return [...works.values()];
}

/** Plain text as LaTeX reads it. */
const latex = (text: string) => text.replace(/[&%#_]/g, "\\$&");

/** What an entry says of a preprint, and never of the published version. */
const OF_PREPRINT = new Set([
  "institution",
  "howpublished",
  "organization",
  "series",
  "type",
  "eprint",
  "eprinttype",
  "eprintclass",
  "archiveprefix",
  "primaryclass",
  "version",
  "month",
  "day",
  "pmid",
  "urldate",
]);
const PREPRINT_NOTE = /\b(?:\w*rxiv|ssrn|preprint|working paper|discussion paper)\b/i;

/**
 * The entry with what was found. Its key stays, so the citations keep
 * working, and so do the title, the authors and every field we don't know.
 */
export function withFound(work: EntryWork, { kind, version }: Proposal): EntryDraft {
  const { entry } = work;
  const now = entry.fields.map(({ name, value }) => ({ name, value }));
  if (kind === "doi")
    return {
      key: entry.key,
      type: entry.type,
      fields: [
        ...now.filter(({ name }) => name !== "doi"),
        { name: "doi", value: version.doi },
      ],
    };

  const type =
    version.type === "book"
      ? "book"
      : version.type === "chapter"
        ? "incollection"
        : version.type === "conference"
          ? "inproceedings"
          : "article";
  const has = (name: string) => entry.fields.some((one) => one.name === name);
  const place =
    type === "book"
      ? null
      : type !== "article"
        ? "booktitle"
        : has("journaltitle")
          ? "journaltitle"
          : "journal";
  const year = has("date") && !has("year") ? "date" : "year";
  const found = new Map<string, string>([
    ...(place ? [[place, latex(version.container)] as const] : []),
    ["volume", version.volume],
    ["number", version.issue],
    ["pages", version.pages.replace(/(\d)\s*[-–]\s*(\d)/, "$1--$2")],
    ["publisher", type === "article" ? "" : latex(version.publisher)],
    [year, version.year || work.year],
    ["doi", version.doi],
  ]);
  // What the published version replaces: its own fields, and those that name the preprint.
  const goes = (name: string, value: string) =>
    ["journal", "journaltitle", "booktitle", "issue"].includes(name) ||
    OF_PREPRINT.has(name) ||
    (name === "note" && PREPRINT_NOTE.test(value)) ||
    // The address was the preprint's. The DOI leads to the published version.
    (name === "url" && isPreprint(work));
  const fields = now.flatMap(({ name, value }) => {
    const next = found.get(name);
    if (next === undefined) return goes(name, value) ? [] : [{ name, value }];
    found.delete(name);
    return next ? [{ name, value: next }] : [];
  });
  for (const [name, value] of found) if (value) fields.push({ name, value });
  return { key: entry.key, type, fields };
}

/** The edits that put what was found in a .bib file's text. Null when the entry is gone. */
export function foundEdits(
  text: string,
  work: EntryWork,
  proposal: Proposal,
): SourceEdit[] | null {
  const entry = parseBibEntries(text).entries.find(({ key }) => key === work.id);
  return (
    (entry &&
      planEntryEdits(text, entry.key, withFound(checkedEntry(entry), proposal))) ??
    null
  );
}

/** An entry as it is, and as it would be. */
export function entryChange(work: EntryWork, proposal: Proposal) {
  const edits = foundEdits(work.source, work, proposal);
  return edits && { before: work.source, after: applyEdits(work.source, edits) };
}

/** Where a .tex file cites works with a notice, and where its entries are in a .bib file. */
export function keyFlags(
  file: string,
  text: string,
  toneOf: ReadonlyMap<string, CitationFlag["tone"]>,
): CitationFlag[] {
  if (!toneOf.size) return [];
  const keys = /\.bib$/i.test(file)
    ? parseBibEntries(text).entries.map(({ key, keyFrom, keyTo }) => ({
        key,
        from: keyFrom,
        to: keyTo,
      }))
    : extractCitePositions(text);
  return keys.flatMap(({ key, from, to }) => {
    const tone = toneOf.get(key);
    return tone ? [{ from, to, tone, selected: false }] : [];
  });
}
