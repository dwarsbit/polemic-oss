// @vitest-environment happy-dom
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertionOf, SYMBOLS } from "@scholarkit/symbols";
import { applyEdits } from "@/lib/changes";
import { latexCompletionSource } from "@/lib/completion";
import { insertPackages, setEnsurePackagesHandler } from "@/lib/editor-figure";
import { setApplyEditsHandler } from "@/lib/editor-edits";
import { setInsertHandler } from "@/lib/editor-insert";
import { definesCommand, insertSymbol } from "@/lib/symbols";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";

const DOC =
  "\\documentclass{article}\n\\begin{document}\nLet $x y$.\n\\end{document}\n";
const text = () => useEditorStore.getState().content;
const write = (next: string) => useEditorStore.getState().setContent(next);
const pick = (command: string) => {
  const symbol = SYMBOLS.find((one) => one.command === command)!;
  return insertSymbol({
    ...insertionOf(symbol),
    package: symbol.package,
    asMath: !symbol.text,
  });
};

beforeEach(() => {
  useProjectStore.setState({ activeFile: "main.tex", mainFile: "main.tex" });
  useEditorStore.getState().loadContent(DOC);
  setInsertHandler((insert) => {
    const at = text().indexOf(" y$");
    write(text().slice(0, at) + ` ${insert}` + text().slice(at));
  });
  setEnsurePackagesHandler((packages) => {
    const next = insertPackages(text(), packages);
    if (next === text()) return null;
    write(next);
    return "main.tex";
  });
  setApplyEditsHandler((edits) => {
    write(applyEdits(text(), edits));
    return true;
  });
});
afterEach(() => {
  setInsertHandler(null);
  setEnsurePackagesHandler(null);
  setApplyEditsHandler(null);
});

describe("insertSymbol", () => {
  it("adds only the symbol when LaTeX has it", async () => {
    expect(await pick("\\leq")).toBeNull();
    expect(text()).toBe(DOC.replace("x y", "x \\leq y"));
  });

  it("brings the package along, and takes both back", async () => {
    const added = await pick("\\llbracket");
    expect(added?.name).toBe("stmaryrd");
    expect(text()).toContain("{article}\n\\usepackage{stmaryrd}\n");
    expect(text()).toContain("$x \\llbracket y$");
    await added!.undo();
    expect(text()).toBe(DOC);
  });

  it("takes both back after more was written", async () => {
    const added = await pick("\\llbracket");
    write(text().replace("Let", "Now let").replace("y$.", "y$. More."));
    await added!.undo();
    expect(text()).toBe(DOC.replace("Let", "Now let").replace("y$.", "y$. More."));
  });

  it("doesn't add a package twice or beside one that has the command", async () => {
    await pick("\\llbracket");
    expect(await pick("\\rrbracket")).toBeNull();
    useEditorStore.getState().loadContent(DOC.replace("article", "acmart"));
    expect(await pick("\\because")).toBeNull();
    expect(text()).not.toContain("amssymb");
  });

  it("leaves the package out when the document defines the command", async () => {
    const own = DOC.replace("\n", "\n\\newcommand{\\llbracket}{[\\![}\n");
    useEditorStore.getState().loadContent(own);
    expect(await pick("\\llbracket")).toBeNull();
    expect(text()).not.toContain("stmaryrd");
  });
});

describe("definesCommand", () => {
  it("sees the ways to define a command, and not a longer name", () => {
    for (const how of [
      "\\newcommand{\\Box}{x}",
      "\\renewcommand*\\Box{x}",
      "\\def\\Box{x}",
      "\\let\\Box\\square",
      "\\DeclareMathOperator{\\Box}{box}",
    ]) {
      expect(definesCommand(how, "\\Box"), how).toBe(true);
    }
    expect(definesCommand("\\newcommand{\\Boxes}{x} \\Box", "\\Box")).toBe(false);
  });
});

describe("autocomplete", () => {
  const options = (typed: string) => {
    const state = EditorState.create({ doc: typed });
    const found = latexCompletionSource(
      new CompletionContext(state, typed.length, false),
    );
    return (found as CompletionResult).options;
  };

  it("offers every symbol once, with the package it needs", () => {
    const labels = options("\\sq").map(({ label }) => label);
    expect(labels.filter((label) => label === "\\sqsubseteq")).toHaveLength(1);
    expect(new Set(labels).size).toBe(labels.length);
    expect(options("\\ll").find(({ label }) => label === "\\llbracket")?.detail).toBe(
      "stmaryrd",
    );
  });

  it("adds the package with the command", () => {
    const ensure = vi.fn(() => null);
    setEnsurePackagesHandler(ensure);
    const view = new EditorView({ state: EditorState.create({ doc: "$\\llb" }) });
    const option = options("\\llb").find(({ label }) => label === "\\llbracket")!;
    (option.apply as (...args: unknown[]) => void)(view, option, 1, 5);
    expect(view.state.doc.toString()).toBe("$\\llbracket ");
    expect(ensure).toHaveBeenCalledWith(["stmaryrd"]);
    view.destroy();
  });
});
