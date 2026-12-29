// @vitest-environment happy-dom
import type { TaskInfo, TaskResult } from "@scholarkit/account-menu";
import { currentTasks, dismissTask, taskResult } from "@scholarkit/account-menu";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { startDraft } from "@/lib/drafts/run";
import type { TalkOptions } from "@/lib/drafts/draft";
import { readPaper } from "@/lib/drafts/paper";
import { setPanelCommandHandler } from "@/lib/panel-commands";
import { useProjectStore } from "@/store/project";
import { useSettingsStore } from "@/store/settings";
import { useWorkStore } from "@/store/work";
import { openTask, taskServer } from "./work";

const asked = vi.fn();
const written = vi.fn(async (_dir: string, _path: string, _text: string) => {});
const tasks = vi.fn();
vi.mock("@/lib/query-client", () => ({ invalidateGitState: vi.fn(async () => {}) }));
vi.mock("@/lib/tauri", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  aiAgentTurn: (request: unknown) => asked(request),
  writeProjectFile: (dir: string, path: string, text: string) =>
    written(dir, path, text),
  accountTasks: (method: string, path: string, json?: object) =>
    tasks(method, path, json),
}));

const TALK: TalkOptions = {
  kind: "talk",
  minutes: 10,
  audience: "mixed",
  notes: false,
  questions: false,
  use: [],
};
const paper = readPaper(
  "\\documentclass{article}\\title{Trust}\\begin{document}\\section{Method}We asked.\\end{document}",
);
const opened = vi.fn(async (_path: string) => {});
const main = vi.fn(async (_path: string) => {});

const task = (more: Partial<TaskInfo>): TaskInfo => ({
  id: "t1",
  app: "polemic",
  kind: "citations",
  name: "main.tex",
  place: { project: "p1", path: "main.tex" },
  state: "done",
  done: 1,
  total: 1,
  problem: null,
  startedAt: "",
  endedAt: "",
  later: false,
  ...more,
});

beforeEach(async () => {
  for (const { id } of currentTasks()) await dismissTask(id);
  vi.clearAllMocks();
  useWorkStore.setState({ place: { project: "p1" }, checkScope: "project" });
  useSettingsStore.setState({
    assistantSource: "own",
    ai: { baseUrl: "http://localhost:1", apiKey: "k", model: "m" } as never,
  });
  useProjectStore.setState({
    project: { path: "/p", name: "Trust" } as never,
    files: [
      { path: "main.tex", isDir: false, children: [] },
      { path: "talk.tex", isDir: false, children: [] },
    ] as never,
    activeFile: "talk.tex",
    refreshFiles: async () => {},
    setMainFile: main,
    openFile: opened,
  } as never);
});

describe("work in the background", () => {
  it("writes a draft next to the paper only when it is opened", async () => {
    asked.mockResolvedValue({
      role: "assistant",
      content: JSON.stringify({
        slides: [
          { layout: "title", heading: "Trust", points: [] },
          {
            layout: "content",
            heading: "We asked",
            points: ["Once"],
            from: "Method",
          },
        ],
      }),
    });
    await startDraft("main.tex", paper, TALK);
    await vi.waitFor(() => expect(currentTasks()[0]?.state).toBe("done"));
    expect(written).not.toHaveBeenCalled();

    const [ready] = currentTasks();
    // Another project's draft isn't written here.
    useWorkStore.setState({ place: { project: "p2" } });
    expect(await openTask(ready)).toBe(false);
    useWorkStore.setState({ place: { project: "p1" } });
    expect(await openTask(ready)).toBe(true);
    // The paper changed or not: what the draft needs of it went with the task.
    expect(written).toHaveBeenCalledWith(
      "/p",
      "talk-2.tex",
      expect.stringContaining("We asked"),
    );
    expect(main).toHaveBeenCalledWith("talk-2.tex");
    expect(opened).toHaveBeenCalledWith("talk-2.tex");
    expect(currentTasks()).toEqual([]);
  });

  it("keeps an answer without a draft in the list, with why", async () => {
    asked.mockResolvedValue({ role: "assistant", content: "I can't." });
    await startDraft("main.tex", paper, TALK);
    await vi.waitFor(() => expect(currentTasks()[0]?.state).toBe("done"));
    const [ready] = currentTasks();
    await expect(openTask(ready)).rejects.toThrow("no draft in it");
    const kept: TaskResult = await taskResult(ready.id);
    expect(kept.answers).toHaveLength(1);
  });

  it("opens the citation check on what was checked", async () => {
    const show = vi.fn();
    setPanelCommandHandler("show-citation-check", show);
    expect(await openTask(task({}))).toBe(true);
    expect(opened).toHaveBeenCalledWith("main.tex");
    expect(useWorkStore.getState().checkScope).toBe("file");
    await openTask(task({ place: { project: "p1" } }));
    expect(useWorkStore.getState().checkScope).toBe("project");
    expect(show).toHaveBeenCalledTimes(2);
    setPanelCommandHandler("show-citation-check", null);
  });

  it("gives the server's refusal with its code", async () => {
    tasks.mockResolvedValue({
      status: 402,
      body: { error: "assistant_plan", message: "Comes with Plus." },
    });
    await expect(taskServer.call("POST", "/api/tasks", {})).rejects.toMatchObject({
      code: "assistant_plan",
      message: "Comes with Plus.",
    });
  });
});
