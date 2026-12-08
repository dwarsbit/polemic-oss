// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { Editor } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { parseTex } from "@/lib/visual/parse";
import {
  focusNextInsertedTable,
  noteNextPastedTable,
  visualTexExtensions,
} from "@/lib/visual/extensions";
import { serializeTex } from "@/lib/visual/serialize";
import { emptyTable } from "@/lib/table-generate";
import { tableFromCells } from "@/lib/table-paste";
import type { DocNode } from "@/lib/visual/doc-types";

/** Tables in the Visual face, edited where they stand. */

const TABLE = [
  "\\begin{table}[h]",
  "  \\centering",
  "  \\caption{Results}",
  "  \\label{tab:results}",
  "  \\begin{tabular}{lr}",
  "    \\toprule",
  "    Name & Value \\\\",
  "    \\midrule",
  "    Speed & \\textbf{3.0} \\\\",
  "    \\bottomrule",
  "  \\end{tabular}",
  "\\end{table}",
].join("\n");

let editor: Editor | null = null;

afterEach(() => {
  editor?.destroy();
  editor = null;
  document.body.innerHTML = "";
});

async function mount(body: string): Promise<Editor> {
  const host = document.createElement("div");
  host.className = "visual-editor";
  document.body.append(host);
  editor = new Editor({
    element: host,
    extensions: [
      StarterKit.configure({
        document: false,
        heading: false,
        listItem: false,
        hardBreak: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
        link: false,
        strike: false,
      }),
      ...visualTexExtensions,
    ],
    content: parseTex(`\\begin{document}\n${body}\n\\end{document}\n`) as never,
  });
  // The table view renders after the editor's own render.
  await act(async () => {});
  return editor;
}

function tex(): string {
  return serializeTex(editor!.getJSON() as DocNode);
}

function cell(text: string): HTMLTableCellElement {
  const td = [
    ...document.querySelectorAll<HTMLTableCellElement>(".vis-table-cell"),
  ].find((el) => el.textContent === text);
  if (td === undefined) throw new Error(`no cell ${text}`);
  return td;
}

async function press(td: HTMLElement, shiftKey = false) {
  await act(async () => {
    td.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, shiftKey, buttons: 1 }),
    );
  });
}

function input(): HTMLInputElement {
  const el = document.querySelector<HTMLInputElement>(".vis-table-input");
  if (el === null) throw new Error("no cell in edit");
  return el;
}

async function type(el: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function key(el: HTMLElement, name: string, shiftKey = false) {
  await act(async () => {
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: name, bubbles: true, shiftKey }),
    );
  });
}

describe("Visual table", () => {
  it("shows the caption, the label and formatted cells", async () => {
    await mount(TABLE);
    expect(
      document.querySelector<HTMLInputElement>(".vis-table-caption-input")?.value,
    ).toBe("Results");
    expect(document.querySelector(".vis-table-label")?.textContent).toBe("tab:results");
    expect(cell("3.0").innerHTML).toContain("<strong>3.0</strong>");
    expect(cell("Name").className).toContain("line-top-thick");
    expect(cell("Speed").className).toContain("line-bottom-thick");
  });

  it("edits a cell's LaTeX in place, keeping the rest of the float", async () => {
    await mount(TABLE);
    await press(cell("3.0"));
    expect(input().value).toBe("\\textbf{3.0}");
    await type(input(), "\\textbf{4.5}");
    expect(tex()).toContain("Speed & \\textbf{4.5} \\\\");
    expect(tex()).toContain("\\caption{Results}");
    expect(tex()).toContain("\\label{tab:results}");
  });

  it("moves with Tab and adds a row after the last cell", async () => {
    await mount(TABLE);
    await press(cell("Speed"));
    await key(input(), "Tab");
    expect(input().value).toBe("\\textbf{3.0}");
    await key(input(), "Tab");
    await type(input(), "Mass");
    expect(tex()).toMatch(/Mass +& +\\\\/);
  });

  it("merges a Shift+click range from the toolbar", async () => {
    await mount(TABLE);
    await press(cell("Name"));
    await press(cell("Value"), true);
    const merge = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Merge"]',
    )!;
    expect(merge.disabled).toBe(false);
    await act(async () => merge.click());
    expect(tex()).toContain("\\multicolumn{2}{c}{Name Value}");
  });

  it("takes the caption out and puts an empty one back", async () => {
    await mount(TABLE);
    await press(cell("Name"));
    const toggle = () =>
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="Remove the caption"], button[aria-label="Add a caption"]',
      )!;
    await act(async () => toggle().click());
    expect(tex()).not.toContain("\\caption");
    await act(async () => toggle().click());
    expect(tex()).toContain("\\caption{}");
  });

  it("starts a table just inserted in its first cell", async () => {
    focusNextInsertedTable();
    await mount(emptyTable(3, 2));
    expect(input().getAttribute("aria-label")).toBe("Row 1, column 1");
    await type(input(), "Item");
    expect(tex()).toMatch(/Item\s*&\s*&\s*\\\\/);
  });

  it("says a pasted table was pasted and puts the plain text back", async () => {
    noteNextPastedTable({ rows: 2, columns: 2, text: "Item\tMean\nTrust\t3.82\n" });
    await mount(
      tableFromCells([
        ["Item", "Mean"],
        ["Trust", "3.82"],
      ]),
    );
    const notice = document.querySelector(".vis-table-notice");
    expect(notice?.textContent).toContain("Pasted 2 rows and 2 columns as a table");
    const plain = [...notice!.querySelectorAll("button")].find(
      (b) => b.textContent === "Paste as plain text",
    )!;
    await act(async () => plain.click());
    expect(document.querySelector(".vis-table-grid")).toBeNull();
    expect(tex()).toContain("Item\tMean");
    expect(tex()).toContain("Trust\t3.82");
    expect(tex()).not.toContain("tabular");
  });

  it("drops the pasted notice at the next key", async () => {
    noteNextPastedTable({ rows: 2, columns: 2, text: "a\tb\nc\td" });
    await mount(
      tableFromCells([
        ["a", "b"],
        ["c", "d"],
      ]),
    );
    expect(document.querySelector(".vis-table-notice")).not.toBeNull();
    await key(document.body, "Escape");
    expect(document.querySelector(".vis-table-notice")).toBeNull();
  });

  it("stays a plain card when the table is not one the grid reads", async () => {
    await mount("\\begin{table}\n\\includegraphics{a.png}\n\\end{table}");
    expect(document.querySelector(".vis-table-grid")).toBeNull();
    expect(document.querySelector(".vis-figure-card")).not.toBeNull();
  });
});
