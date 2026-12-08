// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { editTableAt, hasTableAt } from "@/lib/editor-table";
import { serializeTable, setCell } from "@/lib/table-grid";
import { useDialogsStore } from "@/store/dialogs";

/** The Edit table window from the Code face. */

const TABLE = [
  "\\begin{table}[h]",
  "  \\centering",
  "  \\begin{tabular}{ll}",
  "    a & b \\\\",
  "  \\end{tabular}",
  "  \\caption{Results}",
  "\\end{table}",
].join("\n");

describe("Code face", () => {
  it("opens the table at the cursor and saves it in one change", () => {
    const view = new EditorView({
      state: EditorState.create({ doc: `Intro.\n\n${TABLE}\n` }),
      parent: document.body,
    });
    const pos = view.state.doc.toString().indexOf("a & b");
    expect(hasTableAt(view, 0)).toBe(false);
    expect(editTableAt(view, pos)).toBe(true);
    const request = useDialogsStore.getState().tableGrid!;
    expect(request.grid.rows).toEqual([["a", "b"]]);
    const edited = setCell(request.grid, 0, 1, "c");
    // What the dialog's Save does.
    request.onSave(serializeTable(edited));
    expect(view.state.doc.toString()).toContain("    a & c \\\\");
    expect(view.state.doc.toString()).toContain("\\caption{Results}");
    useDialogsStore.getState().setTableGrid(null);
    view.destroy();
  });
});

// The Visual face edits tables in place: see VisualTable.dom.test.tsx.
