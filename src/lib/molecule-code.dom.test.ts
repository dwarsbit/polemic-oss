// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { moleculeAt, moleculeCode } from "@/lib/molecule-code";
import { useDiagramsStore } from "@/store/diagrams";

/** The drawings of molecules in the Code face. */

const CODE = [
  "% Made in Molecule: Ethanol",
  "  % scholarkit-molecule:eJyrVg==",
  "  {",
  "  \\chemfig{-[:30]-[:330]OH}",
  "  }",
].join("\n");
const PAPER = `Before\n\\begin{figure}\n  ${CODE}\n  \\caption{Ethanol}\n\\end{figure}`;

let view: EditorView;

function mount(readOnly = false) {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc: PAPER,
      extensions: [moleculeCode, EditorState.readOnly.of(readOnly)],
    }),
  });
}
const button = () => document.querySelector<HTMLButtonElement>(".cm-molecule-edit");
function request() {
  const { request } = useDiagramsStore.getState();
  if (!request || request === "new" || !("molecule" in request))
    throw new Error("Nothing asked for a molecule.");
  return request;
}

beforeEach(() => useDiagramsStore.setState({ request: null }));
afterEach(() => view.destroy());

it("shows a button in place of the line that holds the drawing", () => {
  mount();
  expect(button()?.textContent).toBe("Edit molecule");
  expect(view.contentDOM.textContent).not.toContain("scholarkit-molecule");
  expect(view.contentDOM.textContent).toContain("Made in Molecule: Ethanol");
  button()!.click();
  expect(request().molecule).toBe(CODE);
});

it("puts new code where the old code is by then", () => {
  mount();
  button()!.click();
  view.dispatch({ changes: { from: 0, insert: "Someone else types. " } });
  expect(request().replace!("% new\n{\n}")).toBe(true);
  expect(view.state.doc.toString()).toBe(
    `Someone else types. ${PAPER.replace(CODE, "% new\n  {\n  }")}`,
  );
});

it("says so when the code is gone", () => {
  mount();
  button()!.click();
  view.dispatch({ changes: { from: 0, to: view.state.doc.length } });
  expect(request().replace!("% new")).toBe(false);
  expect(view.state.doc.toString()).toBe("");
});

it("finds the drawing around the cursor, and only there", () => {
  mount();
  expect(moleculeAt(view, PAPER.indexOf("chemfig{"))).not.toBeNull();
  expect(moleculeAt(view, 2)).toBeNull();
});

it("changes nothing in a project that can only be read", () => {
  mount(true);
  expect(button()).toBeNull();
  expect(view.contentDOM.textContent).not.toContain("eJyrVg");
  expect(moleculeAt(view, PAPER.indexOf("chemfig{"))).toBeNull();
});
