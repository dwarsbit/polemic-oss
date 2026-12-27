/**
 * Figure wrapping and preamble package management, both served by the
 * mounted editor (the same handler pattern as editor-format). The pure
 * helpers are unit-tested; the handlers apply them to the live view.
 */

import { freshLineInsert } from "./editor-insert";

const INCLUDE_RE = /\\includegraphics(?:\[[^\]]*\])?\{([^}]*)\}/g;

/** The \includegraphics command containing `pos`, or on its line. */
export function findIncludeGraphics(
  doc: string,
  pos: number,
): { from: number; to: number; path: string } | null {
  let match: RegExpExecArray | null;
  INCLUDE_RE.lastIndex = 0;
  while ((match = INCLUDE_RE.exec(doc)) !== null) {
    if (match.index <= pos && pos <= match.index + match[0].length) {
      return { from: match.index, to: match.index + match[0].length, path: match[1] };
    }
  }
  // Not on the command: accept one on the same line as the cursor.
  INCLUDE_RE.lastIndex = 0;
  while ((match = INCLUDE_RE.exec(doc)) !== null) {
    const before = doc.lastIndexOf("\n", match.index);
    const after = doc.indexOf("\n", match.index);
    if (pos > before && (after === -1 || pos < after)) {
      return { from: match.index, to: match.index + match[0].length, path: match[1] };
    }
  }
  return null;
}

/** "figures/my-plot_v2.pdf" -> "fig:my-plot-v2". */
export function figureLabel(path: string): string {
  const stem = (path.split("/").pop() ?? "").replace(/\.[^.]+$/, "");
  const slug = stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `fig:${slug || "figure"}`;
}

/** Wrap the include command in a figure environment. */
export function wrapIncludeFigure(
  include: string,
  path: string,
  caption = "Caption",
): string {
  return [
    "\\begin{figure}[htbp]",
    "  \\centering",
    `  ${include}`,
    `  \\caption{${caption}}`,
    `  \\label{${figureLabel(path)}}`,
    "\\end{figure}",
  ].join("\n");
}

/** A figure scaffold with a placeholder include, when nothing is found. */
export function figureScaffold(): string {
  return wrapIncludeFigure("\\includegraphics[width=\\textwidth]{file}", "file");
}

/**
 * The edit "Wrap in Figure" makes at `pos`: the \includegraphics there
 * (or on its line) wrapped in a figure, else a scaffold at the cursor.
 * The figure lands on its own lines, never mid-line.
 */
export function planWrapFigure(
  doc: string,
  pos: number,
): { from: number; to: number; insert: string } {
  const hit = findIncludeGraphics(doc, pos);
  const from = hit ? hit.from : pos;
  const to = hit ? hit.to : pos;
  const figure = hit
    ? wrapIncludeFigure(doc.slice(from, to), hit.path)
    : figureScaffold();
  const lineStart = doc.lastIndexOf("\n", from - 1) + 1;
  const lineEnd = doc.indexOf("\n", to);
  const before = doc.slice(lineStart, from);
  const after = doc.slice(to, lineEnd === -1 ? doc.length : lineEnd);
  return { from, to, insert: freshLineInsert(figure, before, after) };
}

const USEPACKAGE_RE = /\\(?:usepackage|RequirePackage)(?:\[[^\]]*\])?\{([^}]*)\}/g;

/** The whole `\documentclass` command, options over several lines
 *  included, with the rest of its line. */
export const DOCUMENTCLASS_LINE_RE =
  /^[^%\n]*\\documentclass\s*(?:\[[^\]]*\])?\s*\{[^}]*\}[^\n]*\n/m;

/** Packages and classes that bring another package's commands themselves.
 *  Loading that one too stops the compile: a command is defined twice. */
const BRINGS_AMSSYMB = [
  "newtxmath",
  "newpxmath",
  "newtx",
  "newpx",
  "txfonts",
  "pxfonts",
  "unicode-math",
  "stix",
  "stix2",
  "mathabx",
  "MnSymbol",
  "fdsymbol",
  "mathdesign",
  "acmart",
  "beamer",
];

const CLASS_RE = /\\documentclass\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/;

/** Packages that are not \usepackage'd anywhere in the document. */
export function missingPackages(doc: string, packages: string[]): string[] {
  const loaded = new Set<string>();
  let match: RegExpExecArray | null;
  USEPACKAGE_RE.lastIndex = 0;
  while ((match = USEPACKAGE_RE.exec(doc)) !== null) {
    for (const name of match[1].split(",")) {
      loaded.add(name.trim());
    }
  }
  const documentclass = CLASS_RE.exec(doc)?.[1];
  if (documentclass) loaded.add(documentclass.trim());
  if (BRINGS_AMSSYMB.some((name) => loaded.has(name))) loaded.add("amssymb");
  return packages.filter((name) => !loaded.has(name));
}

/** Setup lines a package wants right after it, when the app adds it:
 *  pgfplots warns about its backwards-compatibility mode otherwise. */
const PACKAGE_SETUP: Record<string, string> = {
  pgfplots: "\\pgfplotsset{compat=1.16}\n",
};

/** Options a package needs when the app adds it: wasysym's integrals stop a
 *  document from compiling when amsmath comes after it. */
const PACKAGE_OPTIONS: Record<string, string> = {
  wasysym: "nointegrals",
};

/** The `\usepackage` command the app adds for a package. */
export function usepackage(name: string): string {
  const options = PACKAGE_OPTIONS[name];
  return `\\usepackage${options === undefined ? "" : `[${options}]`}{${name}}`;
}

/** The `\usepackage` lines for the packages `doc` doesn't load yet. */
export function packageLines(doc: string, packages: string[]): string {
  return missingPackages(doc, packages)
    .map((name) => `${usepackage(name)}\n${PACKAGE_SETUP[name] ?? ""}`)
    .join("");
}

/**
 * Insert missing `\usepackage{...}` lines after the `\documentclass`
 * line. Returns the new document: the input when nothing is missing,
 * or when it has no `\documentclass` (see main-preamble.ts).
 */
export function insertPackages(doc: string, packages: string[]): string {
  const classMatch = DOCUMENTCLASS_LINE_RE.exec(doc);
  if (classMatch === null) return doc;
  const at = classMatch.index + classMatch[0].length;
  return doc.slice(0, at) + packageLines(doc, packages) + doc.slice(at);
}

// --- Editor-served handlers -----------------------------------------------

type WrapFigureHandler = () => boolean;
/** Gives the path of the file that got the lines, or null when none was missing. */
type EnsurePackagesHandler = (
  packages: string[],
) => string | null | Promise<string | null>;

let wrapHandler: WrapFigureHandler | null = null;
let ensureHandler: EnsurePackagesHandler | null = null;

/** Called by the editor component to serve wrap requests. */
export function setWrapFigureHandler(h: WrapFigureHandler | null) {
  wrapHandler = h;
}

/** Called by the editor component to serve package requests. Returns
 *  the previous handler, for a face that steps in for a while (the
 *  Visual face) to put back when it goes. */
export function setEnsurePackagesHandler(
  h: EnsurePackagesHandler | null,
): EnsurePackagesHandler | null {
  const previous = ensureHandler;
  ensureHandler = h;
  return previous;
}

/**
 * Wrap the \includegraphics at the cursor in a figure environment
 * (a scaffold is inserted when none is found), ensuring graphicx is
 * loaded. Returns true when the document changed. No-op when the
 * editor is not mounted.
 */
export function wrapFigure(): boolean {
  const changed = wrapHandler?.() ?? false;
  if (changed) {
    ensureHandler?.(["graphicx"]);
  }
  return changed;
}

/**
 * Add missing \usepackage lines to the open document, or for a chapter to its main file.
 * Gives the path of the file that got them, or null when none was missing.
 */
export async function ensurePackages(packages: string[]): Promise<string | null> {
  return (await ensureHandler?.(packages)) ?? null;
}
