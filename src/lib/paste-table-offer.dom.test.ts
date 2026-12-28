// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { pasteTableOffer } from "@/lib/paste-table-offer";
import { setEnsurePackagesHandler } from "@/lib/editor-figure";

/** The Code face's paste of spreadsheet cells. */

let view: EditorView | null = null;

afterEach(() => {
  view?.destroy();
  view = null;
  setEnsurePackagesHandler(null);
  document.body.innerHTML = "";
});

function mount(doc: string): EditorView {
  const parent = document.createElement("div");
  document.body.append(parent);
  view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      selection: { anchor: doc.length },
      extensions: [pasteTableOffer],
    }),
  });
  return view;
}

function paste(target: EditorView, text: string, html = "") {
  const data = {
    getData: (type: string) =>
      type === "text/plain" ? text : type === "text/html" ? html : "",
  };
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: data });
  target.contentDOM.dispatchEvent(event);
}

function offer(): HTMLElement | null {
  return document.querySelector(".paste-table-offer");
}

describe("pasteTableOffer", () => {
  it("pastes cells as text and offers a table", () => {
    const v = mount("Before\n");
    paste(v, "Item\tMean\nTrust\t3.82\n");
    expect(v.state.doc.toString()).toBe("Before\nItem\tMean\nTrust\t3.82\n");
    expect(offer()?.textContent).toContain("Pasted 2 rows and 2 columns");
  });

  it("swaps the text for a table and asks for its packages", async () => {
    const ensure = vi.fn();
    setEnsurePackagesHandler(ensure);
    const v = mount("Before\n");
    paste(v, "Item\tMean\nTrust\t3.82\n");
    const button = offer()!.querySelector("button")!;
    expect(button.textContent).toBe("Insert as a table");
    button.click();
    await vi.waitFor(() => expect(ensure).toHaveBeenCalled());
    const doc = v.state.doc.toString();
    expect(doc.startsWith("Before\n\\begin{table}[htbp]")).toBe(true);
    expect(doc).toContain("\\begin{tabular}{lr}");
    expect(doc).toContain("Trust & 3.82");
    expect(ensure).toHaveBeenCalledWith(["booktabs"]);
    expect(offer()).toBeNull();
  });

  it("drops the offer at the next edit", () => {
    const v = mount("");
    paste(v, "a\tb\nc\td");
    expect(offer()).not.toBeNull();
    v.dispatch({ changes: { from: v.state.doc.length, insert: "x" } });
    expect(offer()).toBeNull();
  });

  it("leaves other pastes to the editor", () => {
    const v = mount("");
    paste(v, "\\textbf{bold}");
    expect(offer()).toBeNull();
    expect(v.state.doc.toString()).toBe("\\textbf{bold}");
  });
});
