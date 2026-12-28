import { useCallback, useEffect, useRef } from "react";
import { firstName } from "@scholarkit/collab";
import { usePlusNeeded } from "@scholarkit/assistant";
import {
  diagramSize,
  useDiagramEditor,
  type DiagramAssistant,
} from "@scholarkit/diagrams";
import { useSource } from "@/components/Assistant";
import { collectAssetPaths } from "@/lib/assets";
import {
  diagramFigure,
  freeDiagramPath,
  isChartPath,
  isMoleculePath,
  isPlotPath,
} from "@/lib/diagrams";
import { ensurePackages } from "@/lib/editor-figure";
import { insertAtCursor } from "@/lib/editor-insert";
import { errorText } from "@/lib/error-text";
import { features, isWeb } from "@/lib/target";
import { isTauri, readAsset, saveDiagram } from "@/lib/tauri";
import { send, useAssistantStore } from "@/store/assistant";
import { useDiagramsStore } from "@/store/diagrams";
import { reportDiagram, usePresenceStore } from "@/store/presence";
import { usePreviewStore } from "@/store/preview";
import { useProjectStore } from "@/store/project";

/** The open project's folder or address. */
function projectDir(): string {
  const { project } = useProjectStore.getState();
  if (!project) throw new Error("No project is open.");
  return project.path;
}

/** The assistant in the diagram editor answers with the model of the one in the text. */
function useDiagramAssistant(): DiagramAssistant {
  const source = useSource();
  const plan = useAssistantStore((s) => s.usage?.plan ?? null);
  const plusNeeded = usePlusNeeded(features.ownAiProvider);
  return {
    send: () => send,
    model: source.label,
    plan,
    blocked: source.plus
      ? plusNeeded
      : source.blocked === null
        ? null
        : { words: source.blocked },
    onAnswered: () => void useAssistantStore.getState().refreshUsage(),
  };
}

/** The dialog a diagram is drawn in, for whoever asks through store/diagrams. */
export function DiagramEditor() {
  const request = useDiagramsStore((s) => s.request);
  const peers = usePresenceStore((s) => s.peers);

  const editing = useCallback(
    (path: string) => {
      const peer = peers.find((peer) => peer.diagram === path);
      return peer ? firstName(peer.name) : null;
    },
    [peers],
  );
  const assistant = useDiagramAssistant();
  /** Drawn from a paragraph: the figure goes under it. */
  const below = useRef(false);
  const { create, edit, dialog } = useDiagramEditor({
    read: async (path) => new TextDecoder().decode(await readAsset(projectDir(), path)),
    save: async (path, svg, name) => {
      const { files, refreshFiles } = useProjectStore.getState();
      const target = path ?? freeDiagramPath(name, collectAssetPaths(files));
      try {
        await saveDiagram(projectDir(), target, svg);
      } catch (e) {
        throw new Error(errorText(e), { cause: e });
      }
      if (path) {
        useDiagramsStore.getState().saved();
        // The text is the same, so nothing else asks for a new PDF of the paper.
        const preview = usePreviewStore.getState();
        if (preview.autoCompile) void preview.compileNow();
      } else {
        ensurePackages(["graphicx"]);
        const figure = diagramFigure(target, name, diagramSize(svg)?.width ?? 0);
        insertAtCursor(figure, undefined, { below: below.current });
      }
      await refreshFiles();
      return target;
    },
    pictures: {
      // On the desktop, the window takes dropped files itself.
      drops: !isTauri() || isWeb,
      list: () => collectAssetPaths(useProjectStore.getState().files),
      read: async (path) =>
        new Blob([(await readAsset(projectDir(), path)) as BlobPart]),
    },
    assistant,
    editing,
    onEditing: reportDiagram,
    onProblem: (message) => usePreviewStore.getState().setNotice(message),
  });

  useEffect(() => {
    // Plots open in components/FormulaEditor, charts in ChartEditor and molecules in MoleculeEditor.
    if (
      !request ||
      (request !== "new" && ("chart" in request || "molecule" in request))
    )
      return;
    const path = request !== "new" && "path" in request ? request.path : null;
    if (path && (isPlotPath(path) || isChartPath(path) || isMoleculePath(path))) return;
    useDiagramsStore.getState().open(null);
    void useAssistantStore.getState().refreshUsage();
    if (path) return edit(path);
    const text = request !== "new" && "text" in request ? request.text : undefined;
    below.current = text !== undefined;
    void create(text);
  }, [request, create, edit]);

  return dialog;
}
