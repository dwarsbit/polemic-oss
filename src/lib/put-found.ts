import type { CheckedWork, Proposal } from "@scholarkit/assistant";
import { t } from "@scholarkit/i18n";
import type { SourceEdit } from "@/lib/changes";
import { currentText, writeFileEdits } from "@/lib/project-texts";
import { foundEdits, type EntryWork } from "@/lib/reference-check";
import { useProjectStore } from "@/store/project";

/** Puts what was found in the .bib files: one step to undo for each file. */
export async function putFound(
  uses: { work: CheckedWork; proposal: Proposal }[],
): Promise<void> {
  const files = [...new Set(uses.map(({ work }) => (work as EntryWork).file))];
  let written = false;
  for (const file of files) {
    const text = await currentText(file);
    const edits: SourceEdit[] = [];
    for (const { work, proposal } of uses) {
      if ((work as EntryWork).file !== file) continue;
      const found =
        text === null ? null : foundEdits(text, work as EntryWork, proposal);
      if (!found)
        throw new Error(t("{key} isn't in {file} any more.", { key: work.id, file }));
      edits.push(...found);
    }
    if (text === null) continue;
    const { activeFile, buffers } = useProjectStore.getState();
    if (
      !(await writeFileEdits(file, text, edits, "input.reference", {
        isolate: true,
      })) &&
      edits.length
    )
      throw new Error(t("Open the file to change it."));
    written ||= file !== activeFile && buffers[file] === undefined;
  }
  // The panels read their files again when the list is new.
  if (written) await useProjectStore.getState().refreshFiles();
}
