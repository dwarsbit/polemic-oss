import { beforeEach, describe, expect, it, vi } from "vitest";
import { ensureInMainFile, planPreamble, readPreamble } from "./main-preamble";
import { applyEdits } from "@/lib/changes";
import { useEditorStore } from "@/store/editor";
import { useProjectStore } from "@/store/project";

const disk = vi.hoisted(() => ({ files: {} as Record<string, string> }));
vi.mock("@/lib/tauri", async (original) => ({
  ...(await original<typeof import("@/lib/tauri")>()),
  readProjectFile: async (_: string, path: string) => {
    if (disk.files[path] === undefined) throw new Error("missing");
    return disk.files[path];
  },
  writeProjectFile: async (_: string, path: string, text: string) => {
    disk.files[path] = text;
  },
}));

const doc = (preamble: string) =>
  `${preamble}\n\\begin{document}\n\\input{chapters/one}\n\\end{document}\n`;
const MAIN = doc("\\documentclass{article}");

describe("readPreamble", () => {
  const read = (files: Record<string, string>, main: string, path = "main.tex") =>
    readPreamble(main, path, Object.keys(files), async (file) => files[file] ?? null);

  it("takes in the files the preamble reads, not those of the text", async () => {
    const { source, files } = await read(
      {
        "setup.tex": "\\input{macros}\n\\usepackage{ours}",
        "macros.tex": "\\newtheorem{lemma}{Lemma}",
        "ours.sty": "\\RequirePackage{booktabs}",
        "chapters/one.tex": "\\section{One}",
      },
      doc("\\documentclass{article}\n\\input{setup}\n% \\input{old}"),
    );
    expect([...files].sort()).toEqual(["macros.tex", "ours.sty", "setup.tex"]);
    expect(source).toContain("\\newtheorem{lemma}");
    expect(source).toContain("\\RequirePackage{booktabs}");
    expect(source).not.toContain("\\input");
  });

  it("looks next to a main file in a folder, and survives a circle", async () => {
    const { files } = await read(
      { "paper/a.tex": "\\input{b}", "paper/b.tex": "\\input{a}" },
      doc("\\documentclass{article}\n\\input{a}"),
      "paper/main.tex",
    );
    expect([...files]).toEqual(["paper/a.tex", "paper/b.tex"]);
  });
});

describe("planPreamble", () => {
  const plan = (main: string, source: string, theorem?: string) =>
    applyEdits(main, planPreamble(main, source, { packages: ["amsthm"], theorem }));

  it("adds the package after the class and the theorem at the end", () => {
    const main = doc("\\documentclass{article}\n\\title{A}");
    expect(plan(main, main.split("\\begin{document}")[0]!, "lemma")).toBe(
      doc(
        "\\documentclass{article}\n\\usepackage{amsthm}\n\\title{A}\n\\newtheorem{lemma}{Lemma}",
      ),
    );
  });

  it("adds nothing that another file of the preamble has", () => {
    const main = doc("\\documentclass{article}\n\\input{setup}");
    const source =
      "\\documentclass{article}\n\\usepackage{amsthm}\n\\newtheorem{lemma}{Lemma}";
    expect(plan(main, source, "lemma")).toBe(main);
  });

  it("declares no theorem when a file can't be read", () => {
    const main = doc("\\documentclass{article}\n\\input{gone}");
    expect(plan(main, main.split("\\begin{document}")[0]!, "lemma")).not.toContain(
      "\\newtheorem",
    );
  });
});

describe("ensureInMainFile", () => {
  const file = (path: string) => ({
    name: path.split("/").pop()!,
    path,
    isDir: false,
    children: [],
  });
  const open = (activeFile: string, buffers: Record<string, string> = {}) => {
    useEditorStore.getState().loadContent(disk.files[activeFile]!);
    useProjectStore.setState({
      project: { name: "p", path: "/p" } as never,
      files: Object.keys(disk.files).map(file) as never,
      mainFile: "main.tex",
      activeFile,
      buffers,
    });
  };
  beforeEach(() => {
    disk.files = { "main.tex": MAIN, "chapters/one.tex": "\\section{One}\n" };
  });

  it("writes one after the other into the main file, each line once", async () => {
    open("chapters/one.tex");
    await Promise.all([
      ensureInMainFile({ packages: ["booktabs"] }),
      ensureInMainFile({ packages: ["amsthm"], theorem: "lemma" }),
      ensureInMainFile({ packages: ["amsthm"], theorem: "lemma" }),
    ]);
    expect(disk.files["main.tex"]).toBe(
      doc(
        "\\documentclass{article}\n\\usepackage{amsthm}\n\\usepackage{booktabs}\n\\newtheorem{lemma}{Lemma}",
      ),
    );
    expect(disk.files["chapters/one.tex"]).toBe("\\section{One}\n");
  });

  it("keeps the main file's unsaved changes", async () => {
    open("chapters/one.tex", { "main.tex": MAIN.replace("article", "report") });
    await ensureInMainFile({ packages: ["booktabs"] });
    expect(useProjectStore.getState().buffers["main.tex"]).toContain(
      "\\documentclass{report}\n\\usepackage{booktabs}\n",
    );
    expect(disk.files["main.tex"]).toBe(MAIN);
  });

  it("changes nothing without a main file", async () => {
    open("chapters/one.tex");
    useProjectStore.setState({ mainFile: null });
    await ensureInMainFile({ packages: ["booktabs"] });
    expect(disk.files["main.tex"]).toBe(MAIN);
  });
});
