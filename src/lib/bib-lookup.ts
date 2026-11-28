/**
 * Import by ID: turning what a user pastes into an ID to look up (a
 * DOI, an arXiv ID, a PubMed ID or an ISBN), and the work our server
 * finds into an entry draft for the project's bibliography.
 *
 * The Scholarkit server does the looking up (GET /api/lookup/work, in
 * apps/api/src/lookup.ts): it asks OpenAlex, Crossref, DataCite, PubMed
 * or Open Library. Polemic never asks those services itself, so a lookup
 * needs the account.
 */

import type { EntryDraft } from "./bib-entries";
import { lookup, PaperSearchError, workDraft, type LookedUpWork } from "./paper-search";
import { t } from "@scholarkit/i18n";

export type LookupId =
  | { kind: "doi"; id: string }
  /** `1706.03762`, or an older one like `hep-th/9901001`, without its version. */
  | { kind: "arxiv"; id: string }
  /** A PubMed ID, `31452104`, or a PubMed Central one, `PMC6744368`. */
  | { kind: "pubmed"; id: string }
  /** Ten or thirteen digits, without hyphens. */
  | { kind: "isbn"; id: string };

/**
 * An arXiv ID, bare or after `arXiv:`, an arxiv.org address, or its
 * DataCite DOI. New IDs are `YYMM.NNNNN`, older ones name the archive.
 */
const ARXIV =
  /^(?:arxiv:\s*|(?:https?:\/\/)?(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/|(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?10\.48550\/arxiv\.)?(\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}|[a-z]+(?:-[a-z]+)?(?:\.[a-z]{2})?\/\d{7})(?:v\d+)?(?:\.pdf)?\/?$/i;

/** A PubMed ID after `PMID`, or a PubMed address; never a bare number. */
const PUBMED =
  /^(?:pmid:?\s*|(?:https?:\/\/)?(?:www\.)?(?:pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov\/pubmed)\/)(\d{1,9})\/?$/i;

/** A PubMed Central ID, bare or as an address. */
const PMC =
  /^(?:pmcid:?\s*|(?:https?:\/\/)?(?:www\.)?(?:ncbi\.nlm\.nih\.gov\/pmc|pmc\.ncbi\.nlm\.nih\.gov)\/articles\/)?(pmc\d{1,9})\/?$/i;

/** A DOI as the server takes it: printable, at most 200 characters after the prefix. */
const DOI = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[!-~]{1,200})$/i;

function isbnOk(digits: string): boolean {
  if (/^\d{9}[\dX]$/.test(digits)) {
    const sum = [...digits].reduce(
      (total, ch, index) => total + (ch === "X" ? 10 : Number(ch)) * (10 - index),
      0,
    );
    return sum % 11 === 0;
  }
  if (/^97[89]\d{10}$/.test(digits)) {
    const sum = [...digits].reduce(
      (total, ch, index) => total + Number(ch) * (index % 2 ? 3 : 1),
      0,
    );
    return sum % 10 === 0;
  }
  return false;
}

/** An old arXiv ID as arXiv writes it: the archive in lower case, the subject class in capitals. */
function arxivId(id: string): string {
  const old = /^([a-z-]+)(?:\.([a-z]{2}))?\/(\d{7})$/i.exec(id);
  if (!old) return id;
  return `${old[1].toLowerCase()}${old[2] ? `.${old[2].toUpperCase()}` : ""}/${old[3]}`;
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Recognize a DOI, an arXiv ID, a PubMed ID or an ISBN in pasted text:
 * bare IDs, `doi:` / `arXiv:` / `PMID:` / `ISBN` prefixes, and doi.org,
 * arxiv.org and PubMed links. A bare number is read as an ISBN only
 * when its check digit fits, never as a PubMed ID. Null for anything
 * else.
 */
export function parseLookupId(input: string): LookupId | null {
  const text = input.trim().replace(/[.,;]+$/, "");
  if (text.length === 0) return null;
  const arxiv = ARXIV.exec(text);
  if (arxiv) return { kind: "arxiv", id: arxivId(arxiv[1]) };
  const doi = DOI.exec(/^https?:/i.test(text) ? decoded(text) : text);
  if (doi) return { kind: "doi", id: doi[1] };
  const pubmed = PUBMED.exec(text);
  if (pubmed) return { kind: "pubmed", id: pubmed[1] };
  const pmc = PMC.exec(text);
  if (pmc) return { kind: "pubmed", id: pmc[1].toUpperCase() };
  const digits = text
    .replace(/^isbn(?:-1[03])?:?\s*/i, "")
    .replace(/[\s-]/g, "")
    .toUpperCase();
  return isbnOk(digits) ? { kind: "isbn", id: digits } : null;
}

/**
 * The work as an entry draft, with the ID it was found by kept: an arXiv
 * preprint gets its eprint fields, a book its ISBN, a paper its PMID,
 * even when the source left them out.
 */
export function lookedUpDraft(
  work: LookedUpWork,
  taken: string[],
  id: LookupId,
): EntryDraft {
  const filled: LookedUpWork = { ...work };
  if (id.kind === "arxiv" && !filled.arxiv) filled.arxiv = id.id;
  if (id.kind === "isbn" && !filled.isbn) filled.isbn = id.id;
  if (id.kind === "pubmed" && !filled.pmid && /^\d+$/.test(id.id)) filled.pmid = id.id;
  if (id.kind === "doi" && !filled.doi) filled.doi = id.id;
  return workDraft(filled, taken);
}

/** Whether a failed lookup asks the user to sign in. */
export const needsSignIn = (error: unknown) =>
  error instanceof PaperSearchError && error.status === 401;

/**
 * The entry for this ID, looked up by our server. Throws a message to
 * show: sign in, nothing found, too many lookups, or what the server said.
 */
export async function lookUpEntry(id: LookupId, taken: string[]): Promise<EntryDraft> {
  try {
    const { work } = await lookup<{ work: LookedUpWork }>(
      `/api/lookup/work?${new URLSearchParams({ kind: id.kind, id: id.id }).toString()}`,
    );
    return lookedUpDraft(work, taken, id);
  } catch (error) {
    if (!(error instanceof PaperSearchError)) throw error;
    if (error.status === 401) {
      throw new PaperSearchError(
        401,
        error.code,
        t(
          "Sign in to your Scholarkit account to look up DOIs, ISBNs, arXiv and PubMed IDs.",
        ),
      );
    }
    if (error.status === 404) {
      throw new PaperSearchError(
        404,
        error.code,
        t("No work was found for that ID. Check it for typos."),
      );
    }
    throw error;
  }
}
