/**
 * Draft talk or poster: one model call that answers with the draft as
 * JSON, which becomes a new file next to the paper: talk.tex (Beamer) or
 * poster.tex (tikzposter with our scholarkit-poster.sty). The paper
 * doesn't change.
 *
 * Until the author keeps it, a draft says where it came from: its first
 * line is `% draft: <paper>`, and each frame or block has a
 * `% from: <section>` line above it.
 */

import type { ChatMessage } from "@scholarkit/assistant";
import type { Paper } from "./paper";

export type TalkMinutes = 10 | 15 | 20;

export interface TalkOptions {
  kind: "talk";
  minutes: TalkMinutes;
  audience: "specialists" | "mixed";
  notes: boolean;
  questions: boolean;
  /** The figures and tables to use, by id: F1, T2. */
  use: string[];
}

export type PosterSize = "a0" | "a1" | "a2";
export type PosterColor = "plum" | "rust" | "petrol" | "slate" | "ochre" | "ink";

export interface PosterOptions {
  kind: "poster";
  size: PosterSize;
  landscape: boolean;
  columns: number;
  color: PosterColor;
  /** What the QR code opens; "" for no QR code. */
  qr: string;
  use: string[];
}

export type DraftOptions = TalkOptions | PosterOptions;

export const POSTER_SIZES: Array<{ id: PosterSize; label: string; mm: string }> = [
  { id: "a0", label: "A0", mm: "841 × 1189 mm" },
  { id: "a1", label: "A1", mm: "594 × 841 mm" },
  { id: "a2", label: "A2", mm: "420 × 594 mm" },
];

export const POSTER_COLORS: PosterColor[] = [
  "plum",
  "rust",
  "petrol",
  "slate",
  "ochre",
  "ink",
];

/** tikzposter's font size for each paper size. */
const FONT_SIZE: Record<PosterSize, string> = { a0: "25pt", a1: "20pt", a2: "17pt" };

/** About how many slides a talk of this length holds. */
export const slidesFor = (minutes: TalkMinutes) => ({ 10: 8, 15: 11, 20: 14 })[minutes];

/** The most of a paper the model reads. */
const MAX_PAPER = 80_000;

const RULES = String.raw`Use only what the paper says: its text, numbers, figures, tables and citations. Never add a number, a claim or a source the paper doesn't have, and copy every number exactly as the paper writes it. Write LaTeX, as the paper does: copy citations exactly as the paper writes them, such as \cite{lee2020}, and math as $...$. Write short, plain sentences, in the language of the paper. Answer with the JSON only: no other text, no code fence. In the JSON, write each backslash of LaTeX as \\, such as "\\cite{lee2020}".`;

function listOf(paper: Paper, use: string[]): string {
  const lines = [
    ...paper.figures
      .filter((figure) => use.includes(figure.id))
      .map(
        (figure) =>
          `${figure.id}: ${figure.label}, ${figure.caption || figure.images[0]}`,
      ),
    ...paper.tables
      .filter((table) => use.includes(table.id))
      .map(
        (table) =>
          `${table.id}: ${table.label}${table.caption ? `, ${table.caption}` : ""}`,
      ),
  ];
  return lines.length ? lines.join("\n") : "None.";
}

/** The messages that ask for a draft. */
export function draftMessages(paper: Paper, options: DraftOptions): ChatMessage[] {
  const byline = [
    ["Authors", paper.authors],
    ["Institution", paper.institution],
  ]
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}: ${value}`);
  const shared = [
    `Paper: ${paper.title || "(untitled)"}`,
    ...byline,
    "",
    "Its sections:",
    paper.sections.length
      ? paper.sections.map((section) => `- ${section}`).join("\n")
      : "(none)",
    "",
    "Figures and tables you may use, each at most once:",
    listOf(paper, options.use),
    "",
    "The paper's LaTeX, with each figure and table marked by its id:",
    paper.text.slice(0, MAX_PAPER),
  ].join("\n");

  if (options.kind === "talk") {
    const count = slidesFor(options.minutes);
    const system = `You draft a ${options.minutes}-minute conference talk from a LaTeX paper in Polemic, as Beamer slides. ${RULES}

The shape:
{"slides": [{"layout": "title" | "content" | "big" | "quote", "heading": string, "points": string[], "figure": string | null, "table": string | null, "notes": string, "from": string}]}

- About ${count} slides. The first has layout "title": heading is the talk's title.
- "content": a heading that says the slide's point as a short sentence, and at most 4 points of at most 12 words each. A slide with a figure or a table has at most 2 points.
- "big": one number from the paper as the heading, and one point that says what it is.
- "quote": one sentence from the paper, word for word, as the only point.
- figure and table: an id from the list, or null.
- notes: ${options.notes ? "what to say, in at most 50 words." : 'always "".'}
- from: the section of the paper the slide comes from, written exactly as in the list of sections; "" for the title${options.questions ? " and questions" : ""} slide.
- The audience is ${options.audience === "specialists" ? "specialists in the field: keep the field's terms." : "a mixed room: explain each term the field uses, and lead with why it matters."}
${options.questions ? '- End with a slide of layout "title" with the heading "Questions?" and no points.' : "- End with the conclusion: no slide for questions."}`;
    return [
      { role: "system", content: system },
      { role: "user", content: shared },
    ];
  }

  const system = `You draft a conference poster from a LaTeX paper in Polemic. ${RULES}

The shape:
{"title": string, "sections": [{"heading": string, "body": string, "figure": string | null, "table": string | null, "from": string}]}

- title: the poster's title, at most 12 words: the paper's main finding when it has one.
- 4 to 6 sections, in the order people read them: background, question, method, results, what it means. No references section: the poster adds one.
- heading: one to four words. body: LaTeX, at most 70 words, as short paragraphs or an itemize list.
- figure and table: an id from the list, or null. Results get the figures.
- from: the section of the paper it comes from, written exactly as in the list of sections.
- The poster has ${options.columns} columns: write for about ${options.columns * 2} sections' worth of room in all.`;
  return [
    { role: "system", content: system },
    { role: "user", content: shared },
  ];
}

// ---------- The model's answer ----------

interface TalkReply {
  slides: Array<{
    layout?: string;
    heading?: string;
    points?: unknown;
    figure?: string | null;
    table?: string | null;
    notes?: string;
    from?: string;
  }>;
}

interface PosterReply {
  title?: string;
  sections: Array<{
    heading?: string;
    body?: string;
    figure?: string | null;
    table?: string | null;
    from?: string;
  }>;
}

/**
 * A LaTeX command that JSON reads as an escape: \textbf as a tab, \ref
 * as a carriage return, \nu as a new line. Models often write LaTeX's
 * backslashes once.
 */
const MISREAD = /(?<!\\)(?:\\\\)*\\[bfnrt][a-z]/;

/** A lone backslash before a command name, or before what no JSON escape is. */
const LONE = /(?<!\\)((?:\\\\)*)\\(?=[A-Za-z]{2,}|[^"\\/bfnrtuA-Za-z])/g;

/**
 * The JSON in a model's answer, which may come with a fence or words
 * around it. LaTeX written with single backslashes is read as the LaTeX
 * it meant; \n before a capital or a space stays a new line.
 */
export function jsonIn(answer: string): unknown {
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  const raw = answer.slice(start, end + 1);
  if (!MISREAD.test(raw)) {
    try {
      return JSON.parse(raw);
    } catch {
      // Read below as LaTeX with single backslashes.
    }
  }
  try {
    return JSON.parse(
      raw
        .replace(LONE, (_, pairs: string) => `${pairs}\\\\`)
        .replace(/(?<!\\)((?:\\\\)*)\\\\n(?=[A-Z\s])/g, "$1\\n"),
    );
  } catch {
    return null;
  }
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const lines = (value: unknown) =>
  (Array.isArray(value) ? value : []).map(text).filter(Boolean);

/** The model's text as LaTeX can read it: a bare %, & or # is escaped. */
export function tex(value: string): string {
  return value.replace(/(?<!\\)([%&#])/g, "\\$1");
}

/** A section the model named, as the paper writes it; "" when the paper has no such section. */
function sectionOf(paper: Paper, from: unknown): string {
  const name = text(from);
  if (!name) return "";
  const exact = paper.sections.find((section) => section === name);
  if (exact) return exact;
  const loose = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return paper.sections.find((section) => loose(section) === loose(name)) ?? "";
}

/** The figure or table the model named, used once only. */
function pieceOf(paper: Paper, use: string[], used: Set<string>, id: unknown) {
  const name = text(id).toUpperCase();
  if (!name || used.has(name) || !use.includes(name)) return null;
  const piece =
    paper.figures.find((figure) => figure.id === name) ??
    paper.tables.find((table) => table.id === name);
  if (!piece) return null;
  used.add(name);
  return piece;
}

/** A figure's images, side by side, at most `height` tall. */
function figureTex(images: string[], height: string | null): string {
  const width =
    images.length > 1
      ? `${(0.96 / images.length).toFixed(2)}\\linewidth`
      : "\\linewidth";
  const options = height
    ? `width=${width},height=${height},keepaspectratio`
    : `width=${width}`;
  return [
    "\\begin{center}",
    ...images.map((image) => `  \\includegraphics[${options}]{${image}}`),
    "\\end{center}",
  ].join("\n");
}

/** A table as the paper writes it, made smaller when it is wider than the line. */
const tableTex = (tabular: string) =>
  [
    "\\begin{center}",
    "  \\resizebox{\\ifdim\\width>\\linewidth\\linewidth\\else\\width\\fi}{!}{%",
    tabular
      .split("\n")
      .map((line) => `  ${line}`)
      .join("\n"),
    "  }",
    "\\end{center}",
  ].join("\n");

const indent = (block: string, by = "  ") =>
  block
    .split("\n")
    .map((line) => (line ? by + line : line))
    .join("\n");

function preamble(paper: Paper, extra: string[]): string[] {
  const lines = [
    "\\usepackage[T1]{fontenc}",
    "\\usepackage{graphicx}",
    "\\usepackage{booktabs}",
  ];
  for (const line of [...paper.preamble, ...extra]) {
    if (!lines.includes(line)) lines.push(line);
  }
  if (paper.bibliography?.kind === "biblatex") {
    lines.push(paper.bibliography.load, ...paper.bibliography.resources);
  }
  return lines;
}

function byline(paper: Paper): string[] {
  return [
    `\\author{${paper.authors}}`,
    ...(paper.institution ? [`\\institute{${paper.institution}}`] : []),
  ];
}

/** The draft's file name next to the paper: talk.tex, or talk-2.tex when that is taken. */
export function draftPath(
  paperPath: string,
  kind: DraftOptions["kind"],
  files: string[],
): string {
  const dir = paperPath.includes("/")
    ? paperPath.slice(0, paperPath.lastIndexOf("/") + 1)
    : "";
  for (let n = 1; ; n++) {
    const path = `${dir}${kind}${n === 1 ? "" : `-${n}`}.tex`;
    if (!files.includes(path)) return path;
  }
}

/** The new talk.tex, from the model's answer; null when the answer holds no slides. */
export function talkFile(
  answer: string,
  paper: Paper,
  paperPath: string,
  options: TalkOptions,
): { file: string; slides: number } | null {
  const reply = jsonIn(answer) as TalkReply | null;
  if (!reply || !Array.isArray(reply.slides)) return null;
  const used = new Set<string>();
  const frames: string[] = [];
  let title = paper.title;
  for (const [index, raw] of reply.slides.entries()) {
    if (!raw || typeof raw !== "object") continue;
    const layout = text(raw.layout);
    const heading = tex(text(raw.heading));
    const points = lines(raw.points).map(tex);
    if (index === 0 && layout === "title") {
      if (heading) title = heading;
      continue;
    }
    const figure = pieceOf(paper, options.use, used, raw.figure);
    const table = pieceOf(paper, options.use, used, raw.table);
    const parts: string[] = [];
    let open = heading ? `\\begin{frame}{${heading}}` : "\\begin{frame}";
    if (layout === "big") {
      open = "\\begin{frame}";
      parts.push(
        "\\centering",
        `{\\Huge\\bfseries\\usebeamercolor[fg]{frametitle}${heading}\\par}`,
        "\\vspace{1em}",
        ...points.slice(0, 1).map((point) => `{\\Large ${point}\\par}`),
      );
    } else if (layout === "quote") {
      open = "\\begin{frame}";
      parts.push("\\begin{quote}", `  \\Large ${points[0] ?? heading}`, "\\end{quote}");
    } else if (layout === "title") {
      open = "\\begin{frame}";
      parts.push("\\centering", `{\\Huge\\bfseries ${heading}\\par}`);
    } else if (points.length) {
      parts.push(
        "\\begin{itemize}",
        ...points.map((point) => `  \\item ${point}`),
        "\\end{itemize}",
      );
    }
    if (figure && "images" in figure) {
      parts.push(
        figureTex(
          figure.images,
          points.length ? "0.55\\textheight" : "0.75\\textheight",
        ),
      );
    }
    if (table && "tabular" in table) parts.push(tableTex(table.tabular));
    if (!parts.length && !heading) continue;
    const notes = options.notes ? tex(text(raw.notes)) : "";
    if (notes) parts.push(`\\note{${notes}}`);
    const from = sectionOf(paper, raw.from);
    frames.push(
      [
        ...(from ? [`% from: ${from}`] : []),
        open,
        indent(parts.join("\n")),
        "\\end{frame}",
      ].join("\n"),
    );
  }
  if (!frames.length) return null;
  const bib = paper.bibliography;
  const references =
    bib === null
      ? []
      : [
          "\\begin{frame}[allowframebreaks]{References}",
          bib.kind === "biblatex"
            ? "  \\printbibliography[heading=none]"
            : `  \\def\\bibsection{}\n  \\footnotesize\n  \\bibliographystyle{${bib.style}}\n  \\bibliography{${bib.files}}`,
          "\\end{frame}",
        ].join("\n");
  const questions = options.questions && frames.length > 0 ? frames.pop()! : null;
  const ordered = [
    ...frames,
    ...(references.length ? [references] : []),
    ...(questions ? [questions] : []),
  ];
  const file = [
    `% draft: ${paperPath}`,
    "\\documentclass{beamer}",
    "",
    ...preamble(paper, []),
    "",
    `\\title{${title}}`,
    ...byline(paper),
    "\\date{}",
    "",
    "\\begin{document}",
    "",
    "\\begin{frame}",
    "  \\titlepage",
    "\\end{frame}",
    "",
    ordered.join("\n\n"),
    "",
    "\\end{document}",
    "",
  ].join("\n");
  return {
    file,
    slides: frames.length + 1 + (references.length ? 1 : 0) + (questions ? 1 : 0),
  };
}

/** How much room a block takes on a poster, roughly. */
const weightOf = (block: string) =>
  block.length +
  (/\\includegraphics/.test(block) ? 500 : 0) +
  (block.match(/\\\\/g)?.length ?? 0) * 60 +
  120;

/** Blocks in order, cut into `count` columns of about the same height. */
export function intoColumns(blocks: string[], count: number): string[][] {
  const weights = blocks.map(weightOf);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const columns: string[][] = [[]];
  let filled = 0;
  blocks.forEach((block, index) => {
    const column = columns[columns.length - 1];
    const target = (total * columns.length) / count;
    const left = blocks.length - index;
    const columnsLeft = count - columns.length;
    // Start the next column when this one is full, or when every column left needs a block.
    if (
      column.length > 0 &&
      columnsLeft > 0 &&
      (filled + weights[index] / 2 > target || left <= columnsLeft)
    ) {
      columns.push([]);
    }
    columns[columns.length - 1].push(block);
    filled += weights[index];
  });
  while (columns.length < count) columns.push([]);
  return columns;
}

/** The new poster.tex, from the model's answer; null when the answer holds no sections. */
export function posterFile(
  answer: string,
  paper: Paper,
  paperPath: string,
  options: PosterOptions,
): { file: string; sections: number } | null {
  const reply = jsonIn(answer) as PosterReply | null;
  if (!reply || !Array.isArray(reply.sections)) return null;
  const used = new Set<string>();
  const blocks: string[] = [];
  for (const raw of reply.sections) {
    if (!raw || typeof raw !== "object") continue;
    const heading = tex(text(raw.heading));
    const body = tex(text(raw.body));
    const figure = pieceOf(paper, options.use, used, raw.figure);
    const table = pieceOf(paper, options.use, used, raw.table);
    const parts = [
      body,
      figure && "images" in figure ? figureTex(figure.images, null) : "",
      table && "tabular" in table ? tableTex(table.tabular) : "",
    ].filter(Boolean);
    if (!parts.length) continue;
    const from = sectionOf(paper, raw.from);
    blocks.push(
      [
        ...(from ? [`% from: ${from}`] : []),
        `\\block{${heading}}{`,
        indent(parts.join("\n\n")),
        "}",
      ].join("\n"),
    );
  }
  if (!blocks.length) return null;
  const bib = paper.bibliography;
  if (bib !== null) {
    blocks.push(
      [
        "\\block{References}{",
        bib.kind === "biblatex"
          ? "  \\printbibliography[heading=none]"
          : `  \\renewcommand{\\section}[2]{}\\def\\bibsection{}\n  \\small\n  \\bibliographystyle{${bib.style}}\n  \\bibliography{${bib.files}}`,
        "}",
      ].join("\n"),
    );
  }
  const columns = Math.max(1, Math.min(4, options.columns));
  const width = (Math.floor(1000 / columns) / 1000).toString();
  const body = intoColumns(blocks, columns)
    .map((column) =>
      [`  \\column{${width}}`, ...column.map((block) => indent(block))].join("\n"),
    )
    .join("\n\n");
  const classOptions = [
    FONT_SIZE[options.size],
    `${options.size}paper`,
    options.landscape ? "landscape" : "portrait",
    "margin=0mm",
    "innermargin=25mm",
    "blockverticalspace=15mm",
    "colspace=20mm",
  ].join(", ");
  const file = [
    `% draft: ${paperPath}`,
    `\\documentclass[${classOptions}]{tikzposter}`,
    "",
    ...preamble(paper, []),
    "\\usepackage{scholarkit-poster}",
    "",
    `\\postercolor{${options.color}}`,
    `\\title{${tex(text(reply.title)) || paper.title}}`,
    ...byline(paper),
    ...(options.qr.trim() ? [`\\posterqr{${options.qr.trim()}}`] : []),
    "",
    "\\begin{document}",
    "",
    "\\maketitle",
    "",
    "\\begin{columns}",
    body,
    "\\end{columns}",
    "",
    "\\end{document}",
    "",
  ].join("\n");
  return { file, sections: blocks.length };
}

// ---------- A draft in the project ----------

/** A draft's paper, or null when the file isn't a draft (any more). */
export function draftOf(source: string): string | null {
  const first = /^% draft: (.+?)\s*$/m.exec(source.slice(0, 400));
  return first && first.index === 0 ? first[1] : null;
}

/** The sections a draft's frames or blocks came from, in order. */
export const fromLines = (source: string): string[] =>
  [...source.matchAll(/^\s*% from: (.+?)\s*$/gm)].map((match) => match[1]);

/** The file as the author keeps it: no more marks of where it came from. */
export function keepDraft(source: string): string {
  return source.replace(/^% draft: .*\n/, "").replace(/^[ \t]*% from: .*\n/gm, "");
}
