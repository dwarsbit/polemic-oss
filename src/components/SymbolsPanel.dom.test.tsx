// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SymbolsPanel } from "./SymbolsPanel";
import { insertPackages, setEnsurePackagesHandler } from "@/lib/editor-figure";
import { setInsertHandler } from "@/lib/editor-insert";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOC = "\\documentclass{article}\n\\begin{document}\n\\end{document}\n";
const insert = vi.fn();
let host: HTMLElement;
let root: Root;

beforeEach(() => {
  insert.mockClear();
  useProjectStore.setState({ activeFile: "main.tex", mainFile: "main.tex" });
  useEditorStore.getState().loadContent(DOC);
  setInsertHandler(insert);
  setEnsurePackagesHandler((packages) => {
    const { content, setContent } = useEditorStore.getState();
    const next = insertPackages(content, packages);
    setContent(next);
    return next === content ? null : "main.tex";
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<SymbolsPanel />));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  setInsertHandler(null);
  setEnsurePackagesHandler(null);
});

async function find(query: string, command: string) {
  const field = host.querySelector("input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
      field,
      query,
    );
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const row = await vi.waitFor(async () => {
    await act(async () => new Promise((done) => setTimeout(done, 20)));
    const rows = [...host.querySelectorAll<HTMLElement>("[role=option]")];
    const found = rows.find(
      (one) => one.querySelector("code")!.textContent === command,
    );
    expect(found).toBeDefined();
    return found!;
  });
  await act(async () => row.click());
}

describe("SymbolsPanel", () => {
  it("keeps the symbols by group and inserts one", async () => {
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[title="\\\\alpha"]')!.click(),
    );
    expect(insert).toHaveBeenCalledWith("\\alpha", undefined, { asMath: true });
    expect(host.querySelector("[role=status]")).toBeNull();
  });

  it("inserts what it finds, and says which package came along", async () => {
    await find("left double bracket", "\\llbracket");
    expect(insert).toHaveBeenCalledWith("\\llbracket", 10, { asMath: true });
    const note = host.querySelector("[role=status]")!;
    expect(note.textContent).toContain("Added \\usepackage{stmaryrd} for this symbol");
    await act(async () => note.querySelector("button")!.click());
    expect(host.querySelector("[role=status]")).toBeNull();
  });

  it("puts a sign for text in the text", async () => {
    await find("euro", "\\texteuro");
    expect(insert).toHaveBeenCalledWith("\\texteuro", 9, { asMath: false });
  });
});
