import { create } from "zustand";
import { collectAssetPaths } from "@/lib/assets";
import { t } from "@scholarkit/i18n";
import { hasChart } from "@/lib/chart";
import {
  chartOfTest,
  diagramOf,
  isChartPath,
  isMoleculePath,
  isPlotPath,
} from "@/lib/diagrams";
import { hasFormula } from "@/lib/formula";
import { hasMolecule } from "@/lib/molecule";
import { useProjectStore } from "@/store/project";

/**
 * What to open the diagram editor for: a diagram of the project, a new one, or a text to draw. Or
 * a new chart, of the table in a file of the project. Or a molecule: a new one, or the one in some
 * LaTeX code, with what puts new code in its place and says whether it could.
 */
export type DiagramRequest =
  | { path: string }
  | { text: string }
  | "new"
  | { chart: string | null }
  | { molecule: string | null; replace?: (code: string) => boolean };

interface DiagramsState {
  request: DiagramRequest | null;
  /** Counts saves: a diagram's files change and keep their paths. */
  saves: number;
  open: (request: DiagramRequest | null) => void;
  saved: () => void;
}

/** Asks for the diagram editor from anywhere; components/DiagramEditor answers. */
export const useDiagramsStore = create<DiagramsState>((set) => ({
  request: null,
  saves: 0,
  open: (request) => set({ request }),
  saved: () => set((state) => ({ saves: state.saves + 1 })),
}));

/** Draws a new diagram and puts it at the cursor, as a figure. */
export const newDiagram = () => useDiagramsStore.getState().open("new");

/** The files that Chart can read a table from. */
export const DATA_FILE = /\.(?:csv|tsv|xlsx)$/i;

/** Makes a chart and puts it at the cursor, as a figure: of a data file, or of any table. */
export const newChart = (file: string | null = null) =>
  useDiagramsStore.getState().open({ chart: file });

/** Draws a molecule and puts it at the cursor, as a figure. */
export const newMolecule = () => useDiagramsStore.getState().open({ molecule: null });

/** Opens the drawing that is in LaTeX code. */
export const editMolecule = (code: string, replace: (code: string) => boolean) =>
  useDiagramsStore.getState().open({ molecule: code, replace });

/** Has the assistant draw a text, and puts the diagram under the paragraph that is selected. */
export const drawText = (text: string) => useDiagramsStore.getState().open({ text });

/** Opens the diagram at `path` (`….figure.svg`) in the editor. */
export const editDiagram = (path: string) => useDiagramsStore.getState().open({ path });

/** The diagram behind an `\includegraphics` path in the open project; null without one. */
export const diagramBehind = (ref: string): string | null =>
  diagramOf(ref, collectAssetPaths(useProjectStore.getState().files));

/** The same, to edit: null when the project is read-only too. */
export function editableDiagram(ref: string): string | null {
  if (useProjectStore.getState().project?.readOnly) return null;
  const path = diagramBehind(ref);
  const hidden =
    path !== null &&
    ((isPlotPath(path) && !hasFormula) ||
      (isChartPath(path) && !hasChart) ||
      (isMoleculePath(path) && !hasMolecule));
  return hidden ? null : path;
}

/** The chart whose test an `\input` gives, to edit; null for any other. */
export function editableTest(ref: string): string | null {
  const { project, files } = useProjectStore.getState();
  return hasChart && project && !project.readOnly
    ? chartOfTest(ref, collectAssetPaths(files))
    : null;
}

/** What the button for it says. */
export const editLabel = (path: string): string =>
  isMoleculePath(path)
    ? t("Edit molecule")
    : isChartPath(path)
      ? t("Edit chart")
      : isPlotPath(path)
        ? t("Edit plot")
        : t("Edit diagram");
