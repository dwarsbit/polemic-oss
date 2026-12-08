// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TableGridDialog } from "@/components/TableGridDialog";
import { parseTable, tableAt } from "@/lib/table-grid";
import { useDialogsStore } from "@/store/dialogs";

/** The Edit table window: merging a Shift+click range, and Borders. */

const SOURCE = [
  "\\begin{tabular}{lrr}",
  "Country & 2023 & 2024 \\\\",
  "Germany & 412 & 398 \\\\",
  "\\end{tabular}",
].join("\n");

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  useDialogsStore.getState().setTableGrid(null);
  document.body.innerHTML = "";
});

function open(): { saved: string[] } {
  const saved: string[] = [];
  const grid = parseTable(SOURCE, tableAt(SOURCE, 0)!)!;
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => {
    useDialogsStore
      .getState()
      .setTableGrid({ grid, onSave: (latex) => saved.push(latex) });
    root!.render(<TableGridDialog />);
  });
  return { saved };
}

function input(label: string): HTMLInputElement {
  const el = document.querySelector(`input[aria-label="${label}"]`);
  if (el === null) throw new Error(`no ${label}`);
  return el as HTMLInputElement;
}

function button(text: string): HTMLButtonElement {
  const el = [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === text,
  );
  if (el === undefined) throw new Error(`no ${text}`);
  return el;
}

function shiftClick(label: string) {
  act(() => {
    input(label)
      .closest("td")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true, shiftKey: true }));
  });
}

describe("Edit table window", () => {
  it("merges a Shift+click range and unmerges it", () => {
    const { saved } = open();
    expect(button("Merge").disabled).toBe(true);
    act(() => input("Row 1, column 2").focus());
    shiftClick("Row 1, column 3");
    expect(button("Merge").disabled).toBe(false);
    act(() => button("Merge").click());
    // One input now spans both columns, holding both texts.
    expect(input("Row 1, column 2").value).toBe("2023 2024");
    expect(input("Row 1, column 2").closest("td")!.colSpan).toBe(2);
    expect(document.querySelector('input[aria-label="Row 1, column 3"]')).toBeNull();
    act(() => button("Unmerge").click());
    expect(input("Row 1, column 3").value).toBe("");
    expect(button("Merge").disabled).toBe(true);
    shiftClick("Row 1, column 3");
    act(() => button("Merge").click());
    act(() => button("Save").click());
    expect(saved[0]).toContain("Country & \\multicolumn{2}{c}{2023 2024} \\\\");
  });

  it("sets the table's borders", async () => {
    const { saved } = open();
    const trigger = button("Borders");
    await act(async () => {
      trigger.dispatchEvent(
        new PointerEvent("pointerdown", { button: 0, bubbles: true, pointerId: 1 }),
      );
    });
    const item = [...document.querySelectorAll('[role="menuitemradio"]')].find((el) =>
      el.textContent?.includes("Top, below the header, bottom"),
    );
    if (item === undefined) throw new Error("no booktabs item");
    // Radix selects through flushSync: click outside an act batch.
    item.dispatchEvent(
      new PointerEvent("click", { button: 0, bubbles: true, pointerId: 1 }),
    );
    await act(async () => {});
    act(() => button("Save").click());
    expect(saved[0]).toBe(
      [
        "\\begin{tabular}{lrr}",
        "  \\toprule",
        "  Country & 2023 & 2024 \\\\",
        "  \\midrule",
        "  Germany & 412  & 398 \\\\",
        "  \\bottomrule",
        "\\end{tabular}",
      ].join("\n"),
    );
  });
});
