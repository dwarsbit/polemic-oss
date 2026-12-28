/**
 * A LaTeX paper as Draft talk or poster reads it: its title, authors and
 * institution, its sections, its figures (F1, F2…) and tables (T1, T2…),
 * how it cites, and its text with each figure and table marked by its id.
 * Nothing here writes to the paper.
 */

import { resolveIncludePath } from "@/lib/doc-structure";

export interface PaperFigure {
  /** F1, F2…, in the paper's order. */
  id: string;
  /** "Figure 1". */
  label: string;
  caption: string;
  /** The images it shows, as \includegraphics names them. */
  images: string[];
  /** The section it is in; "" before the first. */
  section: string;
}

export interface PaperTable {
  /** T1, T2…, in the paper's order. */
  id: string;
  label: string;
  caption: string;
  /** The tabular itself, as the paper writes it. */
  tabular: string;
  section: string;
}

export type Bibliography =
  | { kind: "bibtex"; style: string; files: string }
  | { kind: "biblatex"; load: string; resources: string[] };

export interface Paper {
  title: string;
  authors: string;
  institution: string;
  sections: string[];
  figures: PaperFigure[];
  tables: PaperTable[];
  /** How the paper cites; null without a bibliography. */
  bibliography: Bibliography | null;
  /** Preamble lines a draft copies: packages it can load, macros, graphics paths. */
  preamble: string[];
  /** The body, without comments, figures and tables as [F1: caption] markers. */
  text: string;
}

/** The most \input levels followed. */
const MAX_DEPTH = 8;

/** The paper's source with every \input and \include in place. */
export async function expandPaper(
  path: string,
  read: (path: string) => Promise<string | null>,
  files: string[],
  seen = new Set<string>(),
): Promise<string> {
  seen.add(path);
  const source = (await read(path)) ?? "";
  if (seen.size > MAX_DEPTH * 8) return source;
  let out = "";
  let last = 0;
  for (const match of withoutComments(source).matchAll(
    /\\(?:input|include)\s*\{([^}]*)\}/g,
  )) {
    const target = resolveIncludePath(match[1].trim(), files);
    if (target === null || seen.has(target)) continue;
    out += source.slice(last, match.index);
    out += await expandPaper(target, read, files, seen);
    last = match.index + match[0].length;
  }
  return out + source.slice(last);
}

/**
 * The source with comments blanked out (same length, so positions hold).
 * `\%` stays.
 */
export function withoutComments(source: string): string {
  return source.replace(
    /(^|[^\\])((?:\\\\)*)%.*$/gm,
    (all, before: string, slashes: string) =>
      (before + slashes).padEnd(all.length, " "),
  );
}

/** The balanced {…} argument starting at `at` (a brace), or null. */
export function braced(
  source: string,
  at: number,
): { value: string; end: number } | null {
  if (source[at] !== "{") return null;
  let depth = 0;
  for (let i = at; i < source.length; i++) {
    const char = source[i];
    if (char === "\\") {
      i++;
      continue;
    }
    if (char === "{") depth++;
    else if (char === "}") {
      depth--;
      if (depth === 0) return { value: source.slice(at + 1, i), end: i + 1 };
    }
  }
  return null;
}

/** Skips spaces and an optional [..] argument after `at`. */
function skipOptional(source: string, at: number): number {
  let i = at;
  while (source[i] === " " || source[i] === "\n" || source[i] === "*") i++;
  if (source[i] !== "[") return i;
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === "[") depth++;
    else if (source[i] === "]" && --depth === 0) {
      i++;
      break;
    }
  }
  while (source[i] === " " || source[i] === "\n") i++;
  return i;
}

/** The arguments of each `\name[..]{…}` in the source, in order. */
export function argumentsOf(source: string, name: string): string[] {
  const found: string[] = [];
  const pattern = new RegExp(String.raw`\\${name}(?![A-Za-z])`, "g");
  for (const match of source.matchAll(pattern)) {
    const arg = braced(source, skipOptional(source, match.index + match[0].length));
    if (arg) found.push(arg.value);
  }
  return found;
}

/** Text as a reader sees it: commands that only add notes or marks left out. */
function plain(value: string): string {
  let text = value;
  for (const name of [
    "thanks",
    "footnote",
    "inst",
    "orcid",
    "orcidlink",
    "email",
    "ead",
  ]) {
    for (;;) {
      const at = text.search(new RegExp(String.raw`\\${name}(?![A-Za-z])`));
      if (at < 0) break;
      const arg = braced(text, skipOptional(text, at + name.length + 1));
      text =
        text.slice(0, at) +
        (arg ? text.slice(arg.end) : text.slice(at + name.length + 1));
    }
  }
  return text
    .replace(/\\and\b|\\AND\b|\\\\(\[[^\]]*\])?/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/(\s*,\s*)+/g, ", ")
    .replace(/^[\s,]+|[\s,]+$/g, "");
}

/** Packages a draft may load as the paper does: they work in Beamer and tikzposter. */
const PACKAGES = new Set([
  "amsmath",
  "amssymb",
  "amsfonts",
  "mathtools",
  "bm",
  "physics",
  "siunitx",
  "booktabs",
  "multirow",
  "makecell",
  "tabularx",
  "array",
  "xspace",
  "tikz",
  "pgfplots",
  "natbib",
  "babel",
  "csquotes",
  "subcaption",
]);

/** The paper's preamble lines a draft can copy as they are. */
function preambleOf(preamble: string): string[] {
  const lines: string[] = [];
  for (const match of preamble.matchAll(
    /\\usepackage\s*(\[[^\]]*\])?\s*\{([^}]*)\}/g,
  )) {
    const names = match[2].split(",").map((name) => name.trim());
    const kept = names.filter((name) => PACKAGES.has(name));
    if (!kept.length) continue;
    lines.push(
      kept.length === names.length
        ? match[0].replace(/\s+/g, " ")
        : `\\usepackage{${kept.join(",")}}`,
    );
  }
  for (const match of preamble.matchAll(
    /^[ \t]*(\\(?:newcommand|renewcommand|providecommand|DeclareMathOperator|graphicspath|newcolumntype)\b.*)$/gm,
  )) {
    const line = match[1].trim();
    const open = line.split("{").length;
    const close = line.split("}").length;
    if (open === close) lines.push(line);
  }
  return lines;
}

function bibliographyOf(source: string): Bibliography | null {
  const biblatex = /\\usepackage\s*(\[[^\]]*\])?\s*\{biblatex\}/.exec(source);
  if (biblatex) {
    return {
      kind: "biblatex",
      load: biblatex[0].replace(/\s+/g, " "),
      resources: [
        ...source.matchAll(/\\addbibresource\s*(\[[^\]]*\])?\s*\{[^}]*\}/g),
      ].map((match) => match[0]),
    };
  }
  const files = argumentsOf(source, "bibliography")[0];
  if (!files) return null;
  return {
    kind: "bibtex",
    style: argumentsOf(source, "bibliographystyle")[0] ?? "plain",
    files,
  };
}

/** Reads a paper from its expanded source. */
export function readPaper(expanded: string): Paper {
  const source = withoutComments(expanded);
  const begin = source.indexOf("\\begin{document}");
  const preamble = begin < 0 ? "" : source.slice(0, begin);
  const endAt = source.indexOf("\\end{document}");
  let body = source.slice(
    begin < 0 ? 0 : begin + "\\begin{document}".length,
    endAt < 0 ? undefined : endAt,
  );

  const title = plain(argumentsOf(source, "title")[0] ?? "");
  const authors = plain(argumentsOf(source, "author").join(", "));
  const institution =
    plain(
      argumentsOf(source, "institute")[0] ??
        argumentsOf(source, "institution").join(", "),
    ) || plain(/organization\s*=\s*\{([^}]*)\}/.exec(source)?.[1] ?? "");

  const sections: string[] = [];
  const sectionAt: Array<{ at: number; name: string }> = [];
  for (const match of body.matchAll(/\\section(?![A-Za-z])/g)) {
    const arg = braced(body, skipOptional(body, match.index + match[0].length));
    if (!arg) continue;
    const name = plain(arg.value);
    if (!name) continue;
    sectionAt.push({ at: match.index, name });
    if (!sections.includes(name)) sections.push(name);
  }
  const sectionOf = (at: number) =>
    sectionAt.filter((section) => section.at < at).pop()?.name ?? "";

  const figures: PaperFigure[] = [];
  const tables: PaperTable[] = [];
  const replacements: Array<{ from: number; to: number; text: string }> = [];
  for (const match of body.matchAll(
    /\\begin\{(figure|table|wrapfigure|sidewaystable)(\*?)\}([\s\S]*?)\\end\{\1\2\}/g,
  )) {
    const inner = match[3];
    const caption = plain(argumentsOf(inner, "caption")[0] ?? "");
    const section = sectionOf(match.index);
    if (match[1].endsWith("figure")) {
      const images = argumentsOf(inner, "includegraphics").map((path) => path.trim());
      if (!images.length) continue;
      const n = figures.length + 1;
      figures.push({ id: `F${n}`, label: `Figure ${n}`, caption, images, section });
      replacements.push({
        from: match.index,
        to: match.index + match[0].length,
        text: `[F${n}: ${caption || images[0]}]`,
      });
    } else {
      const tabular =
        /\\begin\{(tabular\*?|tabularx|tblr|longtable|xltabular)\}[\s\S]*?\\end\{\1\}/.exec(
          inner,
        )?.[0];
      if (!tabular) continue;
      const n = tables.length + 1;
      tables.push({ id: `T${n}`, label: `Table ${n}`, caption, tabular, section });
      replacements.push({
        from: match.index,
        to: match.index + match[0].length,
        text: `[T${n}: ${caption || `Table ${n}`}]`,
      });
    }
  }
  for (const { from, to, text } of replacements.reverse()) {
    body = body.slice(0, from) + text + body.slice(to);
  }

  return {
    title,
    authors,
    institution,
    sections,
    figures,
    tables,
    bibliography: bibliographyOf(source),
    preamble: preambleOf(preamble),
    text: body
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  };
}

/**
 * Numbers in a draft that its paper doesn't have, for the author to
 * check. Leaves out small counts (up to 10), the LaTeX around the text
 * (sizes, widths, columns) and the tables, which come from the paper.
 */
export function numbersNotIn(draft: string, paper: string): string[] {
  const numbersOf = (text: string) =>
    [...text.matchAll(/(?<![\w.,])\d+(?:[.,]\d+)*/g)].map((match) => match[0]);
  const begin = draft.indexOf("\\begin{document}");
  const text = withoutComments(begin < 0 ? draft : draft.slice(begin))
    .replace(
      /\\begin\{(tabular\*?|tabularx|tblr|longtable|xltabular)\}[\s\S]*?\\end\{\1\}/g,
      "",
    )
    .replace(/\\[A-Za-z]+\*?\s*\[[^\]]*\]/g, "")
    .replace(
      /\\(?:cite[a-z]*|[a-z]*cite|ref|eqref|autoref|cref|Cref|label|includegraphics|column|bibliography|bibliographystyle|addbibresource|resizebox|vspace|hspace|fontsize|postercolor|posterqr)\*?\s*\{[^}]*\}(\s*\{[^}]*\})?/g,
      "",
    )
    .replace(
      /[\d.]+\s*\\(?:linewidth|textwidth|textheight|paperwidth|columnwidth)/g,
      "",
    )
    .replace(/[\d.]+\s*(?:pt|mm|cm|em|ex|in)\b/g, "");
  const known = new Set(
    numbersOf(withoutComments(paper)).flatMap((number) => [
      number,
      number.replace(/,/g, "."),
      number.replace(/\./g, ","),
    ]),
  );
  const missing: string[] = [];
  for (const number of numbersOf(text)) {
    if (/^\d+$/.test(number) && Number(number) <= 10) continue;
    if (known.has(number) || known.has(number.replace(/,/g, "."))) continue;
    if (!missing.includes(number)) missing.push(number);
  }
  return missing;
}
