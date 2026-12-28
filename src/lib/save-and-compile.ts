import { usePreviewStore } from "@/store/preview";
import { useProjectStore } from "@/store/project";

/** Cmd/Ctrl+S: saves the open file and, for a .tex file, makes the PDF again. */
export async function saveAndCompile(): Promise<void> {
  await useProjectStore.getState().saveActiveFile();
  if (/\.(?:tex|ltx)$/i.test(useProjectStore.getState().activeFile ?? ""))
    void usePreviewStore.getState().compileNow();
}
