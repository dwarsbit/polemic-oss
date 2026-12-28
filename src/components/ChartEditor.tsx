import { useEffect } from "react";
import { firstName } from "@scholarkit/collab";
import { t } from "@scholarkit/i18n";
import { collectAssetPaths } from "@/lib/assets";
import { useChartHere } from "@/lib/chart";
import {
  CHART,
  codeFigure,
  diagramFigure,
  freeDiagramPath,
  isChartPath,
  noTestFile,
  testFile,
  testInput,
  testPath,
} from "@/lib/diagrams";
import { texPathsOf } from "@/lib/doc-structure";
import { ensurePackages } from "@/lib/editor-figure";
import { insertAtCursor } from "@/lib/editor-insert";
import { errorText } from "@/lib/error-text";
import { readAsset, savePlot } from "@/lib/tauri";
import { DATA_FILE, useDiagramsStore } from "@/store/diagrams";
import { reportDiagram, usePresenceStore } from "@/store/presence";
import { usePreviewStore } from "@/store/preview";
import { useProjectStore } from "@/store/project";

/** The open project's folder or address. */
function projectDir(): string {
  const { project } = useProjectStore.getState();
  if (!project) throw new Error("No project is open.");
  return project.path;
}

/** A data file of the project, for Chart to read. */
const dataFile = (path: string) => ({
  name: path,
  read: async () =>
    new File(
      [(await readAsset(projectDir(), path)) as BlobPart],
      path.slice(path.lastIndexOf("/") + 1),
    ),
});

/**
 * Keeps what a chart's test found in the file that the paper reads. Gives what someone still has
 * to do, or should know.
 */
async function saveSentence(
  chart: string,
  sentence: string | null,
  isNew: boolean,
): Promise<string | null> {
  const { files, writeText } = useProjectStore.getState();
  const path = testPath(chart);
  const had = !isNew && texPathsOf(files).includes(path);
  if (!sentence && !had) return null;
  await writeText(path, sentence ? testFile(chart, sentence) : noTestFile(chart));
  if (!sentence)
    return t(
      "This chart has no test anymore, so its sentence is gone from your paper.",
    );
  return isNew || had
    ? null
    : t("Write {command} where you want the sentence about the test.", {
        command: testInput(chart),
      });
}

/** The dialog a chart is made in, for whoever asks through store/diagrams. */
export function ChartEditor() {
  const request = useDiagramsStore((s) => s.request);
  const peers = usePresenceStore((s) => s.peers);

  const chart = useChartHere({
    read: (path) => readAsset(projectDir(), path),
    code: true,
    save: async (path, files, asCode) => {
      const { files: known, refreshFiles } = useProjectStore.getState();
      const target =
        path ?? freeDiagramPath(files.file, collectAssetPaths(known), CHART);
      const code = asCode ? files.tex() : null;
      if (code) {
        ensurePackages(["pgfplots"]);
        const figure = codeFigure(code, target, files.name);
        insertAtCursor(files.sentence ? `${files.sentence.tex}\n\n${figure}` : figure);
        return target;
      }
      let note: string | null;
      try {
        await savePlot(projectDir(), target, files.svg, files.pdf());
        note = await saveSentence(target, files.sentence?.tex ?? null, path === null);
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
        const figure = diagramFigure(target, files.name, files.width);
        insertAtCursor(files.sentence ? `${testInput(target)}\n\n${figure}` : figure);
      }
      if (files.lost.length)
        usePreviewStore.getState().setNotice(
          t("The PDF can’t show these letters of the chart: {letters}", {
            letters: files.lost.join(" "),
          }),
        );
      else if (note) usePreviewStore.getState().setNotice(note);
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

  const [make, edit] = [chart?.make, chart?.edit];
  useEffect(() => {
    if (!make || !edit || !request || request === "new") return;
    if ("chart" in request) {
      useDiagramsStore.getState().open(null);
      const files = collectAssetPaths(useProjectStore.getState().files);
      void make({
        file: request.chart ? dataFile(request.chart) : undefined,
        files: files.filter((path) => DATA_FILE.test(path)).map(dataFile),
      });
    } else if ("path" in request && isChartPath(request.path)) {
      useDiagramsStore.getState().open(null);
      void edit(request.path);
    }
  }, [request, make, edit]);

  return chart?.dialog;
}
