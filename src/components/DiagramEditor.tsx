import { useCallback, useEffect } from "react";
import { firstName } from "@scholarkit/collab";
import { diagramSize, useDiagramEditor } from "@scholarkit/diagrams";
import { collectAssetPaths } from "@/lib/assets";
import { diagramFigure, freeDiagramPath } from "@/lib/diagrams";
import { ensurePackages } from "@/lib/editor-figure";
import { insertAtCursor } from "@/lib/editor-insert";
import { errorText } from "@/lib/error-text";
import { readAsset, saveDiagram } from "@/lib/tauri";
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
        insertAtCursor(diagramFigure(target, name, diagramSize(svg)?.width ?? 0));
      }
      await refreshFiles();
      return target;
    },
    editing,
    onEditing: reportDiagram,
    onProblem: (message) => usePreviewStore.getState().setNotice(message),
  });

  useEffect(() => {
    if (!request) return;
    useDiagramsStore.getState().open(null);
    if (request === "new") void create();
    else edit(request.path);
  }, [request, create, edit]);

  return dialog;
}
