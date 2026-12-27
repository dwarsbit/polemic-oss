import {
  isShown,
  keptOf,
  namesIn,
  picture,
  type PlotBlock,
  type PlotResult,
  type Results,
  type Sheet,
} from "@scholarkit/formula";
import { lookOf, toPdf, toSvg, withLegend } from "@scholarkit/plots";

/** The size of a plot on paper, in pixels: as wide as a column of text can be. */
const SIZE = { width: 640, height: 300 };

export interface PlotFiles {
  /** Both hold their sheet, so that they can be opened again. */
  svg: string;
  pdf: () => Uint8Array;
}

/** A plot as files, with the sheet it is in. The tint is the color of its first curve. */
export async function plotFiles(
  sheet: Sheet,
  block: PlotBlock,
  result: PlotResult,
  tint: string,
): Promise<PlotFiles> {
  const bare = picture(block, result, SIZE);
  const look = lookOf(tint);
  let own = bare;
  const named = namesIn(bare, block, result);
  if (named.length > 1) {
    // What sets the names of the curves is large, so it only loads for this.
    const { formulaOf, loadFormulas } = await import("@scholarkit/diagrams/formula");
    // Without it, on a lost connection, they show as plain text.
    await loadFormulas().catch(() => {});
    own = withLegend(bare, named, formulaOf);
  }
  const kept = keptOf(sheet);
  return { svg: toSvg(own, look, kept), pdf: () => toPdf(own, look, kept) };
}

/** The first plot of a sheet that shows something. */
export function shownPlot(
  sheet: Sheet,
  results: Results,
): { block: PlotBlock; result: PlotResult } | null {
  for (const block of sheet.blocks) {
    if (block.kind !== "plot") continue;
    const result = results.get(block.id);
    if (result?.kind === "plot" && isShown(block, result)) return { block, result };
  }
  return null;
}

/** Formula's own color, for plots that belong to no other app. */
export const JADE = "#1A8458";
