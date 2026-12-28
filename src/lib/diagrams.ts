import { diagramName, ENDING } from "@scholarkit/diagrams/svg";
import { wrapIncludeFigure } from "@/lib/editor-figure";
import { escapeLatex } from "@/lib/latex-text";

/**
 * Diagrams in a LaTeX project are two files side by side: the drawing,
 * `figures/study-design.figure.svg`, and the PDF `\includegraphics`
 * embeds, `figures/study-design.pdf`, made again at every save. A plot
 * made with Formula, `figures/cooling.formula.svg`, does the same, and
 * so do a chart, `figures/mass.chart.svg`, and a molecule,
 * `figures/aspirin.molecule.svg`.
 */

/** The end of a plot's name. */
export const PLOT = ".formula.svg";
/** The end of a chart's name. */
export const CHART = ".chart.svg";
/** The end of a molecule's name. */
export const MOLECULE = ".molecule.svg";
const DRAWN = /\.(?:figure|formula|chart|molecule)\.svg$/i;

export const isPlotPath = (path: string): boolean => /\.formula\.svg$/i.test(path);
export const isChartPath = (path: string): boolean => /\.chart\.svg$/i.test(path);
export const isMoleculePath = (path: string): boolean => /\.molecule\.svg$/i.test(path);
/**
 * What a chart's test found is a file of its own beside the chart, `figures/mass.test.tex`, so that
 * the paper follows when the chart changes: `\input{figures/mass.test}`.
 */
export const testPath = (chart: string): string => chart.replace(DRAWN, ".test.tex");

/** The chart that the sentence behind an `\input` belongs to; null when it isn't one. */
export function chartOfTest(ref: string, files: Iterable<string>): string | null {
  const [, stem] = /^(.+)\.test(?:\.tex)?$/.exec(ref.trim()) ?? [];
  if (!stem) return null;
  for (const file of files) if (file === `${stem}${CHART}`) return file;
  return null;
}

const isDrawingPath = (path: string): boolean => DRAWN.test(path);

/** The PDF beside a diagram. */
export const diagramPdf = (path: string): string => path.replace(DRAWN, ".pdf");

/**
 * The diagram behind an `\includegraphics` path, with or without the
 * extension, or behind an asset; null when there is none.
 */
export function diagramOf(ref: string, files: Iterable<string>): string | null {
  const pdf =
    ref.trim().replace(/(?:\.(?:figure|formula|chart|molecule)\.svg|\.pdf)$/i, "") +
    ".pdf";
  for (const file of files)
    if (isDrawingPath(file) && diagramPdf(file) === pdf) return file;
  return null;
}

/** The assets as the panel lists them: a diagram once, as its PDF. */
export function withoutDrawings(paths: string[]): string[] {
  const all = new Set(paths);
  return paths.filter((path) => !isDrawingPath(path) || !all.has(diagramPdf(path)));
}

/** Where a new diagram goes: a name LaTeX takes as it is, that no file has yet. */
export function freeDiagramPath(
  name: string,
  files: Iterable<string>,
  ending = ENDING,
): string {
  const taken = new Set([...files].map((file) => file.toLowerCase()));
  const slug =
    name
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "diagram";
  for (let n = 1; ; n++) {
    const stem = `figures/${n === 1 ? slug : `${slug}-${n}`}`;
    if (
      ![ENDING, PLOT, CHART, MOLECULE, ".pdf"].some((one) => taken.has(`${stem}${one}`))
    )
      return `${stem}${ending}`;
  }
}

/** The text column of an article on A4 or Letter, in CSS pixels (345 pt). */
const COLUMN = 460;

/** The figure a new diagram becomes: at its own size, or as wide as the text when it is wider. */
export function diagramFigure(path: string, name: string, width: number): string {
  const stem = diagramPdf(path).replace(/\.pdf$/, "");
  const options = width > COLUMN ? "[width=\\linewidth]" : "";
  return wrapIncludeFigure(
    `\\includegraphics${options}{${stem}}`,
    diagramPdf(path),
    escapeLatex(name.trim() || diagramName(path)),
  );
}

/** What a chart's test found, as the file that the paper reads. */
export const testFile = (chart: string, sentence: string): string =>
  `% From the test in ${chart}. Edit the chart to change it: this file is written again then.\n${sentence}\n`;

/** The same for a chart that has no test anymore. The paper still reads the file. */
export const noTestFile = (chart: string): string =>
  `% The chart in ${chart} has no test now.\n`;

/** Where the paper reads it, above the figure. */
export const testInput = (chart: string): string =>
  `\\input{${testPath(chart).replace(/\.tex$/, "")}}`;

/** The figure of a chart or a molecule that goes in as code. */
export const codeFigure = (code: string, path: string, name: string): string =>
  wrapIncludeFigure(
    code.trim().replaceAll("\n", "\n  "),
    diagramPdf(path),
    escapeLatex(name),
  );
