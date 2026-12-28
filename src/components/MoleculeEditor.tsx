import { useEffect } from "react";
import { firstName } from "@scholarkit/collab";
import { t } from "@scholarkit/i18n";
import { collectAssetPaths } from "@/lib/assets";
import {
  codeFigure,
  diagramFigure,
  freeDiagramPath,
  isMoleculePath,
  MOLECULE,
} from "@/lib/diagrams";
import { ensurePackages } from "@/lib/editor-figure";
import { insertAtCursor } from "@/lib/editor-insert";
import { errorText } from "@/lib/error-text";
import { moleculeNames, useMoleculeHere } from "@/lib/molecule";
import { readAsset, savePlot } from "@/lib/tauri";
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

/** The dialog a molecule is drawn in, for whoever asks through store/diagrams. */
export function MoleculeEditor() {
  const request = useDiagramsStore((s) => s.request);
  const peers = usePresenceStore((s) => s.peers);

  const molecule = useMoleculeHere({
    read: (path) => readAsset(projectDir(), path),
    code: true,
    lookup: moleculeNames,
    save: async (path, files, asCode) => {
      const { files: known, refreshFiles } = useProjectStore.getState();
      const target =
        path ?? freeDiagramPath(files.name, collectAssetPaths(known), MOLECULE);
      if (asCode) {
        ensurePackages(["chemfig"]);
        insertAtCursor(codeFigure(files.tex(), target, files.name));
        return target;
      }
      try {
        await savePlot(projectDir(), target, files.svg, files.pdf());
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
        insertAtCursor(diagramFigure(target, files.name, files.width));
      }
      if (files.lost.length)
        usePreviewStore.getState().setNotice(
          t("The PDF can’t show these letters of the drawing: {letters}", {
            letters: files.lost.join(" "),
          }),
        );
      await refreshFiles();
      return target;
    },
    editing: (path) => {
      const peer = peers.find((peer) => peer.diagram === path);
      return peer ? firstName(peer.name) : null;
    },
    onEditing: reportDiagram,
    onProblem: (message) => usePreviewStore.getState().setNotice(message),
  });

  const [make, edit, editCode] = [molecule?.make, molecule?.edit, molecule?.editCode];
  useEffect(() => {
    if (!make || !edit || !editCode || !request || request === "new") return;
    if ("molecule" in request) {
      useDiagramsStore.getState().open(null);
      const { molecule: code, replace } = request;
      if (code === null) void make();
      else
        void editCode(code, (files) => {
          if (!replace?.(files.tex()))
            throw new Error(
              t(
                "The code of this drawing changed or is gone, so it can’t be saved there.",
              ),
            );
        });
    } else if ("path" in request && isMoleculePath(request.path)) {
      useDiagramsStore.getState().open(null);
      void edit(request.path);
    }
  }, [request, make, edit, editCode]);

  return molecule?.dialog;
}
