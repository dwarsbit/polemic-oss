import {
  autocompletion,
  snippet,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { useProjectStore } from "@/store/project";
import { MATH_SYMBOL_CATEGORIES } from "@/lib/math-symbols";
import { highlightedPassages, latexPassage, passageAt } from "@/lib/passages";
import { projectBibEntry } from "@/lib/project-bib";
import { definesCommand } from "@/lib/symbols";
import { ensurePackages } from "@/lib/editor-figure";
import type { FileEntry } from "@/lib/tauri";
import { SYMBOLS } from "@scholarkit/symbols";
import { t } from "@scholarkit/i18n";

export interface CommandSpec {
  label: string;
  template: string;
  detail: string;
}

export const COMMANDS: CommandSpec[] = [
  { label: "\\section", template: "\\section{${title}}", detail: t("Section heading") },
  {
    label: "\\subsection",
    template: "\\subsection{${title}}",
    detail: t("Subsection heading"),
  },
  {
    label: "\\subsubsection",
    template: "\\subsubsection{${title}}",
    detail: t("Subsubsection heading"),
  },
  { label: "\\textbf", template: "\\textbf{${text}}", detail: t("Bold text") },
  { label: "\\textit", template: "\\textit{${text}}", detail: t("Italic text") },
  { label: "\\emph", template: "\\emph{${text}}", detail: t("Emphasize") },
  { label: "\\underline", template: "\\underline{${text}}", detail: t("Underline") },
  { label: "\\item", template: "\\item ", detail: t("List item") },
  { label: "\\footnote", template: "\\footnote{${note}}", detail: t("Footnote") },
  { label: "\\label", template: "\\label{${key}}", detail: t("Label for referencing") },
  { label: "\\ref", template: "\\ref{${key}}", detail: t("Reference a label") },
  { label: "\\eqref", template: "\\eqref{${key}}", detail: t("Reference an equation") },
  {
    label: "\\usepackage",
    template: "\\usepackage{${package}}",
    detail: t("Load a package"),
  },
  { label: "\\title", template: "\\title{${title}}", detail: t("Document title") },
  { label: "\\author", template: "\\author{${author}}", detail: t("Document author") },
  { label: "\\date", template: "\\date{${date}}", detail: t("Document date") },
  { label: "\\maketitle", template: "\\maketitle", detail: t("Render title block") },
  {
    label: "\\tableofcontents",
    template: "\\tableofcontents",
    detail: t("Table of contents"),
  },
  { label: "\\newpage", template: "\\newpage", detail: t("Page break") },
  {
    label: "\\includegraphics",
    template: "\\includegraphics[width=${width}\\textwidth]{${file}}",
    detail: t("Include an image"),
  },
];

/** Citation commands, by the package that defines them. \\cite and
 *  \\nocite are always available; the rest only when the project
 *  loads natbib or biblatex. */
const CITE_COMMANDS: {
  name: string;
  detail: string;
  package: "natbib" | "biblatex" | null;
}[] = [
  { name: "cite", detail: t("Cite a reference"), package: null },
  {
    name: "nocite",
    detail: t("List in the bibliography without citing"),
    package: null,
  },
  { name: "citet", detail: t("Textual citation: Author (Year)"), package: "natbib" },
  {
    name: "citep",
    detail: t("Parenthetical citation: (Author, Year)"),
    package: "natbib",
  },
  {
    name: "citealt",
    detail: t("Textual citation without parentheses"),
    package: "natbib",
  },
  {
    name: "citealp",
    detail: t("Parenthetical citation without parentheses"),
    package: "natbib",
  },
  { name: "citeauthor", detail: t("Cite the author only"), package: "natbib" },
  { name: "citeyear", detail: t("Cite the year only"), package: "natbib" },
  { name: "parencite", detail: t("Parenthetical citation"), package: "biblatex" },
  { name: "textcite", detail: t("Textual citation"), package: "biblatex" },
  {
    name: "autocite",
    detail: t("Citation in the style's preferred form"),
    package: "biblatex",
  },
  { name: "footcite", detail: t("Citation in a footnote"), package: "biblatex" },
  {
    name: "smartcite",
    detail: t("Footnote citation, or parenthetical inside one"),
    package: "biblatex",
  },
  { name: "citeauthor", detail: t("Cite the author only"), package: "biblatex" },
  { name: "citeyear", detail: t("Cite the year only"), package: "biblatex" },
  { name: "citetitle", detail: t("Cite the title only"), package: "biblatex" },
  {
    name: "fullcite",
    detail: t("Full bibliography entry in the text"),
    package: "biblatex",
  },
];

/** The cite commands the project's packages define, each inserted
 *  with its braces and the key completion opened inside them. */
export function citeCommandOptions(packages: {
  natbib: boolean;
  biblatex: boolean;
}): Completion[] {
  const seen = new Set<string>();
  const out: Completion[] = [];
  for (const cmd of CITE_COMMANDS) {
    if (cmd.package !== null && !packages[cmd.package]) continue;
    if (seen.has(cmd.name)) continue;
    seen.add(cmd.name);
    const insert = snippet(`\\${cmd.name}{\${}}`);
    out.push({
      label: `\\${cmd.name}`,
      type: "function",
      detail: cmd.detail,
      apply: (view, completion, from, to) => {
        insert(view, completion, from, to);
        startCompletion(view);
      },
    });
  }
  return out;
}

/** The cite commands for the open project, from the packages its
 *  .tex files load. */
function projectCiteCommandOptions(): Completion[] {
  const { natbibByFile, biblatexByFile } = useProjectStore.getState();
  return citeCommandOptions({
    natbib: Object.values(natbibByFile).some(Boolean),
    biblatex: Object.values(biblatexByFile).some(Boolean),
  });
}

const ENVIRONMENTS: { name: string; template: string }[] = [
  {
    name: "itemize",
    template: "\\begin{itemize}\n  \\item ${content}\n\\end{itemize}",
  },
  {
    name: "enumerate",
    template: "\\begin{enumerate}\n  \\item ${content}\n\\end{enumerate}",
  },
  { name: "center", template: "\\begin{center}\n  ${content}\n\\end{center}" },
  { name: "quote", template: "\\begin{quote}\n  ${content}\n\\end{quote}" },
  { name: "abstract", template: "\\begin{abstract}\n  ${content}\n\\end{abstract}" },
  {
    name: "equation",
    template:
      "\\begin{equation}\n  \\label{eq:${label}}\n  ${equation}\n\\end{equation}",
  },
  {
    name: "align",
    template: "\\begin{align}\n  \\label{eq:${label}}\n  ${equation}\n\\end{align}",
  },
  {
    name: "figure",
    template:
      "\\begin{figure}[${placement}]\n  \\centering\n  \\includegraphics[width=\\textwidth]{${file}}\n  \\caption{${caption}}\n  \\label{fig:${label}}\n\\end{figure}",
  },
  {
    name: "table",
    template:
      "\\begin{table}[${placement}]\n  \\centering\n  \\begin{tabular}{${cols}}\n    ${cell} & ${cell2} \\\\\n  \\end{tabular}\n  \\caption{${caption}}\n\\end{table}",
  },
];

const ENV_NAMES = [
  "document",
  "abstract",
  "itemize",
  "enumerate",
  "center",
  "quote",
  "equation",
  "align",
  "figure",
  "table",
  "tabular",
  "verbatim",
  "thebibliography",
];

function commandOptions(): Completion[] {
  const envOptions: Completion[] = ENVIRONMENTS.map((env) => ({
    label: `\\begin{${env.name}}`,
    type: "keyword",
    detail: t("Environment"),
    apply: snippet(env.template),
  }));
  const cmdOptions: Completion[] = COMMANDS.map((cmd) => ({
    label: cmd.label,
    type: "function",
    detail: cmd.detail,
    apply: snippet(cmd.template),
  }));
  return [
    ...envOptions,
    ...cmdOptions,
    ...projectCiteCommandOptions(),
    ...mathCommandOptions(),
  ];
}

/** Completions for math symbols from the symbols panel data. */
function mathCommandOptions(): Completion[] {
  const seen = new Set(COMMANDS.map(({ label }) => label));
  const out: Completion[] = [];
  for (const category of MATH_SYMBOL_CATEGORIES) {
    for (const symbol of category.symbols) {
      const cmd = symbol.insert.trim();
      if (!cmd.startsWith("\\") || cmd.includes("{") || seen.has(cmd)) continue;
      seen.add(cmd);
      out.push({
        label: cmd,
        type: "constant",
        detail: symbol.glyph,
        apply: withPackage(snippet(`${cmd} `), cmd, symbol.package),
      });
    }
  }
  // Math constructs with argument templates (skipped above due to braces).
  const constructs: [string, string][] = [
    ["\\frac", "\\frac{${num}}{${den}}"],
    ["\\sqrt", "\\sqrt{${x}}"],
    ["\\sum", "\\sum_{${lower}}^{${upper}}"],
    ["\\int", "\\int_{${lower}}^{${upper}}"],
    ["\\lim", "\\lim_{${to}}"],
    ["\\binom", "\\binom{${n}}{${k}}"],
    ["\\bar", "\\bar{${x}}"],
    ["\\vec", "\\vec{${x}}"],
    ["\\hat", "\\hat{${x}}"],
    ["\\tilde", "\\tilde{${x}}"],
    ["\\overline", "\\overline{${x}}"],
    ["\\underline", "\\underline{${x}}"],
    ["\\mathbb", "\\mathbb{${x}}"],
    ["\\mathcal", "\\mathcal{${x}}"],
    ["\\mathrm", "\\mathrm{${x}}"],
  ];
  for (const [label, template] of constructs) {
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({
      label,
      type: "function",
      detail: t("Math"),
      apply: withPackage(
        snippet(template),
        label,
        label === "\\binom" ? "amsmath" : label === "\\mathbb" ? "amssymb" : undefined,
      ),
    });
  }
  // Every other symbol, below the common ones; those of a package last.
  for (const { command, package: pkg } of SYMBOLS) {
    if (!/^\\[A-Za-z]+$/.test(command) || seen.has(command)) continue;
    out.push({
      label: command,
      type: "constant",
      detail: pkg ?? t("Symbol"),
      boost: pkg === undefined ? -10 : -20,
      apply: withPackage(snippet(`${command} `), command, pkg),
    });
  }
  return out;
}

/** Applies a completion, and adds the package its command comes from. */
function withPackage(
  apply: ReturnType<typeof snippet>,
  command: string,
  pkg: string | undefined,
): ReturnType<typeof snippet> {
  if (pkg === undefined) return apply;
  return (editor, completion, from, to) => {
    apply(editor, completion, from, to);
    if (!definesCommand(editor.state.doc.toString(), command)) {
      void ensurePackages([pkg]);
    }
  };
}

/** Extensions \includegraphics accepts (and our path completion offers). */
export const IMAGE_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".eps", ".gif"];

/** Commands whose first braced argument is a project file path. */
const PATH_COMMANDS: Record<string, { extensions: string[]; kind: string }> = {
  input: { extensions: [".tex"], kind: t("TeX file") },
  include: { extensions: [".tex"], kind: t("TeX file") },
  includegraphics: { extensions: IMAGE_EXTENSIONS, kind: t("Image") },
  bibliography: { extensions: [".bib"], kind: t("Bibliography") },
  addbibresource: { extensions: [".bib"], kind: t("Bibliography") },
};

/** Project-relative paths of all files in the tree, depth first. */
function flattenFilePaths(entries: FileEntry[], out: string[] = []): string[] {
  for (const entry of entries) {
    if (entry.isDir) {
      flattenFilePaths(entry.children, out);
    } else {
      out.push(entry.path);
    }
  }
  return out;
}

/**
 * Completion labels for path arguments: LaTeX resolves these extensions
 * itself, so paths are inserted without one. Image paths keep their
 * extension when two files share a stem, so the reference stays
 * unambiguous (e.g. plot.pdf next to plot.png).
 */
export function pathCompletionLabels(paths: string[]): Map<string, string> {
  const stems = paths.map((path) => path.replace(/\.[^./]+$/, ""));
  const ambiguous = new Set(
    stems.filter((stem, index) => stems.indexOf(stem) !== index),
  );
  const out = new Map<string, string>();
  paths.forEach((path, index) => {
    out.set(ambiguous.has(stems[index]) ? path : stems[index], path);
  });
  return out;
}

/** The passages highlighted in Binder of the work a citation names, inside its `[…]`. */
async function passageCompletion(
  context: CompletionContext,
  place: { key: string; typed: string },
): Promise<CompletionResult | null> {
  const entry = await projectBibEntry(place.key);
  const found = entry && (await highlightedPassages(entry));
  if (!found || context.aborted) return null;
  const section = {
    name: t("Highlighted in “{title}”, from the binder {name}", {
      title: found.title,
      name: found.binder,
    }),
  };
  return {
    from: context.pos - place.typed.length,
    options: found.passages.map((passage, index) => ({
      label: passage.ref,
      detail: passage.text,
      type: "text",
      section,
      apply: latexPassage(passage.ref),
      // In the work's order.
      boost: -Math.min(index, 99),
    })),
    validFor: /^[^\][{}]*$/,
  };
}

export function latexCompletionSource(
  context: CompletionContext,
): CompletionResult | null | Promise<CompletionResult | null> {
  // A passage inside the brackets of \parencite[514a]{republic}
  const line = context.state.doc.lineAt(context.pos);
  const at = context.pos - line.from;
  const place = passageAt(line.text.slice(0, at), line.text.slice(at));
  if (place) return passageCompletion(context, place);

  // Environment name inside \begin{...}
  const envContext = context.matchBefore(/\\begin\{[a-zA-Z*]*/);
  if (envContext && envContext.to === context.pos) {
    return {
      from: envContext.from + "\\begin{".length,
      options: ENV_NAMES.map((name) => ({ label: name, type: "type" })),
      validFor: /^[a-zA-Z*]*$/,
    };
  }

  // Label reference inside \ref{...} or \eqref{...}
  const refContext = context.matchBefore(/\\(eq)?ref\{[^}]*/);
  if (refContext && refContext.to === context.pos) {
    const labels = useProjectStore.getState().allLabels();
    if (labels.length === 0) return null;
    const brace = refContext.text.lastIndexOf("{");
    return {
      from: refContext.from + brace + 1,
      options: labels.map((label) => ({ label, type: "variable" })),
      validFor: /^[^}]*$/,
    };
  }

  // Citation keys inside the \cite family (\citep, \textcite, …)
  const citeContext = context.matchBefore(/\\[A-Za-z]*cite\*?(?:\[[^\]]*\])*\{[^}]*/);
  if (citeContext && citeContext.to === context.pos) {
    const citeKeys = useProjectStore.getState().allCiteKeys();
    if (citeKeys.length === 0) return null;
    const brace = citeContext.text.lastIndexOf("{");
    const from = citeContext.from + brace + 1;
    // With a multi-key \cite{a,b}, complete the key the cursor is in.
    const typed = citeContext.text.slice(brace + 1);
    const keyStart = typed.lastIndexOf(",") + 1;
    return {
      from: from + keyStart,
      options: citeKeys.map((key) => ({ label: key, type: "variable" })),
      validFor: /^[^},]*/,
    };
  }

  // File path inside \input{...}, \include{...}, \includegraphics{...},
  // \bibliography{...} or \addbibresource{...} (\includegraphics may
  // carry options between the command and the brace)
  const pathContext = context.matchBefore(
    /\\(includegraphics|include|input|bibliography|addbibresource)(?:\[[^\]]*\])?\{[^}]*/,
  );
  if (pathContext && pathContext.to === context.pos) {
    const spec = PATH_COMMANDS[pathContext.text.match(/^\\(\w+)/)?.[1] ?? ""];
    if (spec) {
      const { files, activeFile } = useProjectStore.getState();
      const candidates = flattenFilePaths(files).filter(
        (path) =>
          path !== activeFile &&
          spec.extensions.some((ext) => path.toLowerCase().endsWith(ext)),
      );
      if (candidates.length === 0) return null;
      const brace = pathContext.text.lastIndexOf("{");
      const labels = pathCompletionLabels(candidates);
      return {
        from: pathContext.from + brace + 1,
        options: [...labels.entries()].map(([label, path]) => ({
          label,
          type: "file",
          detail: `${spec.kind} (${path})`,
          // Shorter paths first.
          boost: -label.length,
        })),
        validFor: /^[^}\s]*$/,
      };
    }
  }

  // Command name after a backslash
  const cmdContext = context.matchBefore(/\\[a-zA-Z]*/);
  if (cmdContext && cmdContext.to === context.pos) {
    return {
      from: cmdContext.from,
      options: commandOptions(),
      validFor: /^\\[a-zA-Z]*$/,
    };
  }

  return null;
}

export const latexAutocompletion = autocompletion({
  override: [latexCompletionSource],
});
