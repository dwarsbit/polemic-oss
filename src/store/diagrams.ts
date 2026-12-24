import { create } from "zustand";
import { collectAssetPaths } from "@/lib/assets";
import { t } from "@scholarkit/i18n";
import { diagramOf, isPlotPath } from "@/lib/diagrams";
import { hasFormula } from "@/lib/formula";
import { useProjectStore } from "@/store/project";

/** What to open the diagram editor for: a diagram of the project, or a new one. */
export type DiagramRequest = { path: string } | "new";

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

/** Opens the diagram at `path` (`….figure.svg`) in the editor. */
export const editDiagram = (path: string) => useDiagramsStore.getState().open({ path });

/** The diagram behind an `\includegraphics` path in the open project; null without one. */
export const diagramBehind = (ref: string): string | null =>
  diagramOf(ref, collectAssetPaths(useProjectStore.getState().files));

/** The same, to edit: null when the project is read-only too. */
export function editableDiagram(ref: string): string | null {
  if (useProjectStore.getState().project?.readOnly) return null;
  const path = diagramBehind(ref);
  return path && isPlotPath(path) && !hasFormula ? null : path;
}

/** What the button for it says. */
export const editLabel = (path: string): string =>
  isPlotPath(path) ? t("Edit plot") : t("Edit diagram");
