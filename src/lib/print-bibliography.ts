/**
 * The lines that make LaTeX read a .bib file. A citation whose entry is
 * in the project still prints [?] when the document has no
 * \bibliography (or \addbibresource), or one that names another file.
 */

import { braced, withoutComments } from "@/lib/drafts/paper";
import type { SourceEdit } from "@/lib/label-index";

export interface BibliographyContext {
  mainFile: string;
  /** The main file's text; the lines go in there. */
  main: string;
  /** The main file with every \input in place. */
  source: string;
  /** The project's .bib files, by path, with the keys each one defines. */
  bibs: { path: string; keys: string[] }[];
}

const bare = (path: string) =>
  path
    .trim()
    .replace(/^\.\//, "")
    .replace(/\.bib$/i, "");

/** The packages a source loads, without its comments. */
function packagesOf(source: string): Set<string> {
  const loads = source.matchAll(
    /\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g,
  );
  return new Set([...loads].flatMap((m) => m[1].split(",").map((name) => name.trim())));
}

/**
 * The edits to the main file that bring in the .bib file, or null when
 * the document reads it already or there is no clear place for them.
 */
export function planBibliography(
  { mainFile, main, source: expanded }: Omit<BibliographyContext, "bibs">,
  path: string,
): SourceEdit[] | null {
  const source = withoutComments(expanded);
  const text = withoutComments(main);
  const end = /^[ \t]*\\end\s*\{document\}/m.exec(text)?.index ?? -1;
  if (end === -1 || /\\begin\s*\{thebibliography\}/.test(source)) return null;

  // Paths in the source start from the main file's folder.
  const folder = mainFile.slice(0, mainFile.lastIndexOf("/") + 1);
  if (!path.startsWith(folder)) return null;
  const name = path.slice(folder.length);
  const packages = packagesOf(source);
  const beamer = /\\documentclass\s*(?:\[[^\]]*\])?\s*\{beamer\}/.test(source);

  const atEnd = (lines: string): SourceEdit => {
    const framed = beamer
      ? `\\begin{frame}[allowframebreaks]{References}\n${lines.replace(/^/gm, "  ")}\n\\end{frame}`
      : lines;
    const gap = /\n[ \t]*\n$|^$/.test(main.slice(0, end)) ? "" : "\n";
    return { from: end, to: end, insert: `${gap}${framed}\n\n` };
  };

  if (packages.has("biblatex")) {
    const edits: SourceEdit[] = [];
    const read = [
      ...source.matchAll(/\\addbibresource\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g),
    ].some((m) => bare(m[1]) === bare(name));
    if (!read) {
      const begin = /^[ \t]*\\begin\s*\{document\}/m.exec(text)?.index ?? -1;
      if (begin === -1) return null;
      edits.push({ from: begin, to: begin, insert: `\\addbibresource{${name}}\n` });
    }
    if (!/\\print(?:bibliography|bibheading|refsection)/.test(source))
      edits.push(atEnd("\\printbibliography"));
    return edits.length > 0 ? edits : null;
  }

  const command = /\\bibliography\s*(?=\{)/;
  const listed = command.exec(source);
  if (listed !== null) {
    const names = braced(source, listed.index + listed[0].length)?.value ?? "";
    if (names.split(",").some((file) => bare(file) === bare(name))) return null;
    // Named in a chapter: that isn't this file to change.
    const here = command.exec(text);
    if (here === null) return null;
    const list = braced(text, here.index + here[0].length);
    if (list === null) return null;
    const at = list.end - 1;
    const separator = list.value.trim() === "" ? "" : ",";
    return [{ from: at, to: at, insert: `${separator}${bare(name)}` }];
  }

  const style = /\\bibliographystyle\s*\{/.test(source)
    ? ""
    : `\\bibliographystyle{${packages.has("natbib") ? "plainnat" : "plain"}}\n`;
  return [atEnd(`${style}\\bibliography{${bare(name)}}`)];
}
