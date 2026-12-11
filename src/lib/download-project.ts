import { errorText } from "@/lib/error-text";
import { usePreviewStore } from "@/store/preview";

/** Saves the open project as a zip, with every file: the browser's way to take it along. */
export async function downloadProject() {
  try {
    const { projectZip } = await import("@/web/projects");
    const { name, bytes } = await projectZip();
    const url = URL.createObjectURL(
      new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name}.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (e) {
    usePreviewStore.getState().setNotice(errorText(e));
  }
}
