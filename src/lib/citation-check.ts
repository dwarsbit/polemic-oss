/**
 * Reading a LaTeX file for the citation check: every \cite command with
 * the sentence it backs, and the works the .bib files give for its keys.
 * The sentences come from the prose reader the grammar check uses, so
 * commands, comments, math and suggested deletions are left out the same
 * way. The check itself is shared with Cursive (@scholarkit/assistant).
 */

import {
  CITED,
  claimsOf,
  quotesIn,
  sentencesOf,
  withoutCited,
  type CitedWork,
  type FoundCitation,
} from "@scholarkit/assistant";
import { findMatching, parseBibEntries, type BibEntry } from "@/lib/bib-entries";
import { extractProse, type ProseBlock } from "@/lib/prose";

/** A \cite command in the source, with the works it names. */
export interface CiteCommand {
  /** The whole command, [from, to). */
  from: number;
  to: number;
  raw: string;
  items: { key: string; locator: string }[];
}

/** Commands with "cite" in their name that name a work without citing it for what is said. */
const NOT_CITING =
  /^(?:nocite|citeauthor|citetitle|citefield|citename|citelist|citedate|citeurl|fullcite|footfullcite|bibcite|defcitealias|citealias|citestyle|citereset)$/i;

/** A page note as LaTeX writes it (`p.~31`, `31--33`, `\pno~31`), as plain text. */
function locatorOf(note: string): string {
  return note
    .replace(/\\pno\b\s*~?/g, "p. ")
    .replace(/\\ppno\b\s*~?/g, "pp. ")
    .replace(/\\psqq?\b/g, " ff.")
    .replace(/\\[,;! ]/g, " ")
    .replace(/~/g, " ")
    .replace(/---?/g, "–")
    .replace(/\\[A-Za-z]+\s*/g, "")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The end of an optional argument that opens at `from`, or -1: braces may hold a `]`. */
function optionEnd(source: string, from: number): number {
  let depth = 0;
  for (let at = from + 1; at < source.length; at++) {
    const ch = source[at];
    if (ch === "\\") at++;
    else if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (ch === "]" && depth <= 0) return at;
    else if (ch === "\n" && source[at + 1] === "\n") return -1;
  }
  return -1;
}

/**
 * Every citing command, in order: \cite, natbib's \citep and \citet,
 * biblatex's \parencite, \textcite, \autocite and their kin, with the
 * page note of each. Comments are skipped.
 */
export function citeCommands(source: string): CiteCommand[] {
  const found: CiteCommand[] = [];
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === "%") {
      while (i < source.length && source[i] !== "\n") i++;
      continue;
    }
    if (ch !== "\\") continue;
    const name = /^[A-Za-z]+/.exec(source.slice(i + 1, i + 40))?.[0];
    if (!name) {
      // An escaped character, such as \% or \\.
      i++;
      continue;
    }
    if (!/cite/i.test(name) || NOT_CITING.test(name)) {
      i += name.length;
      continue;
    }
    let at = i + 1 + name.length;
    if (source[at] === "*") at++;
    const items: CiteCommand["items"] = [];
    let end = -1;
    // \parencites[3]{a}[5]{b} goes on; the others have one group of keys.
    for (;;) {
      const notes: string[] = [];
      let next = at;
      while (notes.length < 2 && source[next] === "[") {
        const close = optionEnd(source, next);
        if (close === -1) break;
        notes.push(source.slice(next + 1, close));
        next = close + 1;
      }
      if (source[next] !== "{") break;
      const close = findMatching(source, next, "{");
      if (close === -1) break;
      const keys = source
        .slice(next + 1, close)
        .split(",")
        .map((key) => key.trim())
        .filter(Boolean);
      // One note is the page; of two, the second is.
      const locator = locatorOf(notes[notes.length - 1] ?? "");
      keys.forEach((key, n) =>
        items.push({ key, locator: n === keys.length - 1 ? locator : "" }),
      );
      end = close + 1;
      at = end;
      if (!/cites$/i.test(name)) break;
    }
    if (end === -1 || !items.length) {
      i += name.length;
      continue;
    }
    found.push({ from: i, to: end, raw: source.slice(i, end), items });
    i = end - 1;
  }
  return found;
}

/** The arguments of \enquote and its kin: their text is a quote. */
function quotedRanges(source: string): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = [];
  const command =
    /\\(?:enquote|textquote|blockquote|blockcquote|textcquote)\*?(?:\[[^\]]*\])*\s*\{/g;
  for (const match of source.matchAll(command)) {
    const open = match.index + match[0].length - 1;
    const close = findMatching(source, open, "{");
    if (close !== -1) ranges.push({ from: open + 1, to: close });
  }
  return ranges;
}

/** The bodies of quote environments: each is the source's words as a whole. */
function quoteBlocks(source: string): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = [];
  const begin = /\\begin\{(quote|quotation|displayquote|quoting)\}/g;
  for (const match of source.matchAll(begin)) {
    const from = match.index + match[0].length;
    const close = source.indexOf(`\\end{${match[1]}}`, from);
    if (close !== -1) ranges.push({ from, to: close });
  }
  return ranges;
}

/** A block of prose as plain text, with a mark where each citation stands. */
interface Read {
  block: ProseBlock;
  /** Where the block starts and ends in the source. */
  from: number;
  to: number;
  plain: string;
  commands: CiteCommand[];
  /** Inside a quote environment. */
  quoted: boolean;
}

const wordsOf = (text: string) =>
  text.split(/\s+/).filter((word) => /[\p{L}\p{N}]{2}/u.test(word)).length;

/**
 * Every citation of a LaTeX file, in order, with its sentence and the
 * quotes in it. A citation in a footnote that says no more than "See"
 * backs the sentence the footnote hangs on.
 */
export function citationsInLatex(source: string): FoundCitation[] {
  const commands = citeCommands(source);
  if (!commands.length) return [];
  const quoted = quotedRanges(source);
  const environments = quoteBlocks(source);
  const inside = (ranges: { from: number; to: number }[], at: number) =>
    ranges.some((range) => at >= range.from && at < range.to);

  const reads: Read[] = extractProse(source).map((block) => {
    let plain = "";
    const here: CiteCommand[] = [];
    let open: { from: number; to: number }[] = [];
    for (let i = 0; i < block.text.length; i++) {
      const at = block.starts[i];
      const still = open.filter((range) => at < range.to);
      plain += "”".repeat(open.length - still.length);
      open = still;
      const command = commands.find((c) => at >= c.from && at < c.to);
      if (command) {
        if (here[here.length - 1] !== command) {
          here.push(command);
          plain += CITED;
        }
        continue;
      }
      for (const range of quoted) {
        if (at >= range.from && at < range.to && !open.includes(range)) {
          open.push(range);
          plain += "“";
        }
      }
      plain += block.text[i];
    }
    plain += "”".repeat(open.length);
    const from = block.starts[0] ?? 0;
    return {
      block,
      from,
      to: block.ends[block.ends.length - 1] ?? from,
      plain,
      commands: here,
      quoted: inside(environments, from),
    };
  });

  /** What a block says before a place in the source: the sentence a footnote there hangs on. */
  const sentenceBefore = (self: Read, at: number): string => {
    const parent = reads.find(
      (read) => read !== self && read.from < at && read.to > at && !read.quoted,
    );
    if (!parent) return "";
    let text = "";
    for (let i = 0; i < parent.block.text.length && parent.block.starts[i] < at; i++)
      if (
        !commands.some(
          (c) => parent.block.starts[i] >= c.from && parent.block.starts[i] < c.to,
        )
      )
        text += parent.block.text[i];
    return withoutCited(sentencesOf(text).at(-1) ?? "");
  };

  const placed = new Map<
    CiteCommand,
    Pick<FoundCitation, "sentence" | "before" | "quotes">
  >();
  /** A quote environment's text as one quote. */
  const asQuote = (text: string) => {
    const within = quotesIn(text);
    return {
      sentence: text,
      before: "",
      quotes: within.length ? within : quotesIn(`“${text}”`),
    };
  };
  for (const read of [...reads].sort((a, b) => a.from - b.from)) {
    const whole = withoutCited(read.plain);
    if (read.quoted) {
      for (const command of read.commands) placed.set(command, asQuote(whole));
      continue;
    }
    if (!/\p{L}/u.test(whole)) continue;
    let before = "";
    let at = 0;
    for (const piece of sentencesOf(read.plain)) {
      const sentence = withoutCited(piece);
      for (const claim of claimsOf(piece)) {
        const command = read.commands[at++];
        if (!command) break;
        const context = claim.before || before;
        // "See [1]." says nothing of its own: the sentence before it is what is backed.
        const hung =
          wordsOf(claim.text) < 3 ? context || sentenceBefore(read, read.from) : "";
        placed.set(command, {
          sentence: hung || claim.text,
          before: hung ? "" : context,
          quotes: quotesIn(hung || claim.text),
        });
      }
      before = sentence;
    }
  }

  const found: FoundCitation[] = [];
  const seen = new Map<string, number>();
  for (const command of commands) {
    let said = placed.get(command);
    if (!said) {
      // A citation on a line of its own after a quote environment is that quote's.
      const quote = environments.findLast(
        (range) =>
          range.to <= command.from &&
          !/[\p{L}\p{N}]/u.test(
            source
              .slice(range.to, command.from)
              .replace(/\\[A-Za-z]+\*?(?:\{[^}]*\})?/g, ""),
          ),
      );
      const text = quote
        ? reads
            .filter((read) => read.from >= quote.from && read.from < quote.to)
            .map((read) => withoutCited(read.plain))
            .join(" ")
        : "";
      if (text) said = asQuote(text);
    }
    // Not in the text that is read: a preamble, a comment's neighbor, a suggested deletion.
    if (!said || !said.sentence) continue;
    const nth = seen.get(command.raw) ?? 0;
    seen.set(command.raw, nth + 1);
    found.push({
      index: found.length,
      raw: command.raw,
      nth,
      from: command.from,
      to: command.to,
      line: source.slice(0, command.from).split("\n").length,
      items: command.items,
      ...said,
    });
  }
  return found;
}

export const field = (entry: Pick<BibEntry, "fields">, ...names: string[]) => {
  for (const name of names) {
    const value = entry.fields.find((f) => f.name.toLowerCase() === name)?.value;
    if (value?.trim()) return value.trim();
  }
  return "";
};

/** LaTeX accents and commands in a .bib value, as plain letters: {\"u} is ü. */
export function plainOf(value: string): string {
  const accents: Record<string, string> = {
    '"': "\u0308",
    "'": "\u0301",
    "`": "\u0300",
    "^": "\u0302",
    "~": "\u0303",
    c: "\u0327",
    v: "\u030C",
  };
  return value
    .replace(/\\(["'`^~])\s*\{?\\?([A-Za-z])\}?/g, (_, mark: string, letter: string) =>
      (letter + accents[mark]).normalize("NFC"),
    )
    .replace(/\\([cv])\s*\{([A-Za-z])\}/g, (_, mark: string, letter: string) =>
      (letter + accents[mark]).normalize("NFC"),
    )
    .replace(/\\ss\b\s*/g, "ß")
    .replace(/\\&/g, "&")
    .replace(/\\[A-Za-z]+\s*/g, "")
    .replace(/[{}]/g, "")
    .replace(/--+/g, "–")
    .replace(/~/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A .bib entry as the check names and finds it: authors, year, and the details Binder matches. */
export function workOfEntry(entry: BibEntry): CitedWork {
  const names = plainOf(field(entry, "author") || field(entry, "editor"))
    .split(/\s+and\s+/i)
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== "others");
  const year = /\d{4}/.exec(field(entry, "year", "date"))?.[0] ?? "";
  const title = plainOf(field(entry, "title"));
  const doi = field(entry, "doi").replace(/[{}\s]/g, "");
  return {
    author: names,
    year,
    source: {
      work: {
        ...(doi ? { doi } : {}),
        ...(title ? { title } : {}),
        ...(year ? { year } : {}),
        ...(names[0] ? { author: names[0] } : {}),
      },
    },
  };
}

/** The works of the project's .bib files, by key: the first entry with a key counts. */
export function worksOf(bibTexts: string[]): Map<string, CitedWork> {
  const works = new Map<string, CitedWork>();
  for (const text of bibTexts)
    for (const entry of parseBibEntries(text).entries)
      if (!works.has(entry.key)) works.set(entry.key, workOfEntry(entry));
  return works;
}

const ENDS = /[.!?…]+$/;

/**
 * The edit that puts other words in place of a citation's sentence, or of a
 * quote in it: the last place before the citation, in its paragraph, where
 * `from` stands as written. Null when the LaTeX has commands in those words
 * or doesn't have them any more: the writer changes those by hand.
 */
export function rewordingEdit(
  source: string,
  citation: number,
  from: string,
  to: string,
): { from: number; to: number; insert: string } | null {
  const breaks = [...source.slice(0, citation).matchAll(/\n[ \t]*\n/g)];
  const last = breaks[breaks.length - 1];
  const start = last ? last.index + last[0].length : 0;
  const paragraph = source.slice(start, citation);
  const place = (words: string) => {
    const pieces = words.trim().split(/\s+/).filter(Boolean);
    if (!pieces.length) return null;
    // A line break or a tie in the LaTeX is a space in the sentence.
    const pattern = new RegExp(
      pieces
        .map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("(?:\\s|~)+"),
      "g",
    );
    const found = [...paragraph.matchAll(pattern)].pop();
    return found
      ? { from: start + found.index, to: start + found.index + found[0].length }
      : null;
  };
  let at = place(from);
  if (!at) {
    // A sentence's period stands after its citation: the words before it are what changes.
    const mark = ENDS.exec(from.trim())?.[0];
    if (!mark) return null;
    at = place(from.trim().slice(0, -mark.length));
    to = to.trim().replace(ENDS, "");
  }
  if (!at) return null;
  // What a model or a source wrote is plain text: these characters mean something else in LaTeX.
  const insert = to.trim().replace(/(?<!\\)([%&#$_])/g, "\\$1");
  return insert ? { ...at, insert } : null;
}
