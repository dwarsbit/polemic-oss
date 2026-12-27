/**
 * What an insert needs in the preamble, for a chapter: the packages and
 * the theorem environment go into the main file, which has the
 * preamble. What the main file's preamble gets from the project's other
 * files counts as there already.
 */

import { extractIncludes, resolveIncludePath } from "@/lib/doc-structure";
import { findDocumentBegin } from "@/lib/document-markers";
import { DOCUMENTCLASS_LINE_RE, packageLines } from "@/lib/editor-figure";
import type { SourceEdit } from "@/lib/label-index";
import { currentText, writeFileEdits } from "@/lib/project-texts";
import type { FileEntry } from "@/lib/tauri";
import { missingTheoremName } from "@/lib/visual/parse";
import { useProjectStore } from "@/store/project";

export interface PreambleNeeds {
  packages: string[];
  /** A theorem environment to declare when nothing defines it. */
  theorem?: string;
}

const withoutComments = (tex: string) => tex.replace(/(^|[^\\])%.*$/gm, "$1");

/** Does the source start a document of its own? */
export function hasDocumentclass(tex: string): boolean {
  return DOCUMENTCLASS_LINE_RE.test(tex);
}

/**
 * The main file's preamble with the project's files it reads in place:
 * `\input` files, and its own packages and class. `files` holds the
 * paths of those files.
 */
export async function readPreamble(
  main: string,
  mainPath: string,
  paths: string[],
  read: (path: string) => Promise<string | null>,
): Promise<{ source: string; files: Set<string> }> {
  const folder = mainPath.slice(0, mainPath.lastIndexOf("/") + 1);
  const files = new Set<string>();

  async function expand(tex: string): Promise<string> {
    let source = withoutComments(tex);
    const load = async (path: string | null) => {
      if (path === null) return null;
      if (files.has(path)) return "";
      files.add(path);
      const text = await read(path);
      return text === null ? null : expand(text);
    };
    for (const spec of extractIncludes(source)) {
      const text = await load(
        resolveIncludePath(folder + spec, paths) ?? resolveIncludePath(spec, paths),
      );
      // One that can't be read stays, so that nobody takes the text for complete.
      if (text === null) continue;
      source = source.replace(
        /\\(?:input|include)\s*\{([^}]*)\}/g,
        (command, name: string) => (name.trim() === spec ? `\n${text}\n` : command),
      );
    }
    const styles =
      /\\(usepackage|RequirePackage|documentclass|LoadClass)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;
    for (const [, command, names] of [...source.matchAll(styles)]) {
      const extension = /package/i.test(command!) ? ".sty" : ".cls";
      for (const name of names!.split(",").map((part) => part.trim() + extension)) {
        const path = [folder + name, name].find((file) => paths.includes(file));
        source += `\n${(await load(path ?? null)) ?? ""}`;
      }
    }
    return source;
  }

  return { source: await expand(main.slice(0, findDocumentBegin(main))), files };
}

/** The edits that give the main file what `source`, its whole preamble, lacks. */
export function planPreamble(
  main: string,
  source: string,
  { packages, theorem }: PreambleNeeds,
): SourceEdit[] {
  const classLine = DOCUMENTCLASS_LINE_RE.exec(main);
  const begin = findDocumentBegin(main);
  if (classLine === null || begin === -1) return [];
  const edits: SourceEdit[] = [];
  const lines = packageLines(source, packages);
  if (lines !== "") {
    const at = classLine.index + classLine[0].length;
    edits.push({ from: at, to: at, insert: lines });
  }
  const name = theorem === undefined ? null : missingTheoremName(source, theorem);
  if (name !== null) {
    const at = main.lastIndexOf("\n", begin) + 1;
    edits.push({ from: at, to: at, insert: `\\newtheorem{${theorem}}{${name}}\n` });
  }
  return edits;
}

function allPaths(entries: FileEntry[]): string[] {
  return entries.flatMap((entry) =>
    entry.isDir ? allPaths(entry.children) : [entry.path],
  );
}

/** The path of the file that got what was missing, or null when nothing was. */
async function ensure(needs: PreambleNeeds): Promise<string | null> {
  const { mainFile, activeFile, files } = useProjectStore.getState();
  if (mainFile === null || activeFile === null || mainFile === activeFile) return null;
  const main = await currentText(mainFile);
  if (main === null || findDocumentBegin(main) === -1) return null;
  const preamble = await readPreamble(main, mainFile, allPaths(files), currentText);
  // A file that is part of the preamble holds the lines itself.
  if (preamble.files.has(activeFile)) {
    const text = await currentText(activeFile);
    const lines = packageLines(preamble.source, needs.packages);
    if (text === null || lines === "") return null;
    const insert = (text === "" || text.endsWith("\n") ? "" : "\n") + lines;
    const at = text.length;
    const written = await writeFileEdits(
      activeFile,
      text,
      [{ from: at, to: at, insert }],
      "input.paste",
    );
    return written ? activeFile : null;
  }
  // Someone may have changed the file while the others were read.
  const now = await currentText(mainFile);
  if (now !== main) return ensure(needs);
  const edits = planPreamble(main, preamble.source, needs);
  return (await writeFileEdits(mainFile, main, edits, "input.paste")) ? mainFile : null;
}

let queue: Promise<string | null> = Promise.resolve(null);

/**
 * Give the main file's preamble what an insert into the open chapter
 * needs. One at a time: each reads what the one before it wrote. Gives
 * the path of the file that got it, or null when nothing was missing.
 */
export function ensureInMainFile(needs: PreambleNeeds): Promise<string | null> {
  queue = queue.then(() => ensure(needs)).catch(() => null);
  return queue;
}
