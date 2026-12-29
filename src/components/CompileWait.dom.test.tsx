// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CompileWaitCard, compilingText } from "@/components/CompileWait";
import { usePreviewStore, type CompileWait } from "@/store/preview";

let root: Root;
const card = () => document.body.textContent;

async function show(progress: Pick<CompileWait, "state" | "ahead">) {
  usePreviewStore.setState({
    status: "compiling",
    progress: { limitSeconds: 600, since: Date.now(), ...progress } as CompileWait,
  });
  await act(async () => root.render(<CompileWaitCard />));
}
const wait = (seconds: number) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(seconds * 1_000)));

beforeEach(() => {
  vi.useFakeTimers();
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  usePreviewStore.setState({ status: "idle", progress: null });
  vi.useRealTimers();
});

describe("CompileWaitCard", () => {
  it("says that a compile waits for a server only after a few seconds", async () => {
    await show({ state: "queued", ahead: 0 });
    await wait(3);
    expect(card()).toBe("");
    await wait(2);
    expect(card()).toContain("Waiting for a compile server");
  });

  it("stays away while a server works, until the compile takes long", async () => {
    await show({ state: "running", ahead: null });
    await wait(18);
    expect(card()).toBe("");
    await wait(3);
    expect(card()).toContain("Stop compiling");
  });
});

describe("compilingText", () => {
  it("says Compiling… until the wait is a few seconds long", () => {
    const queued = {
      state: "queued",
      ahead: 2,
      limitSeconds: 600,
      since: 0,
    } as CompileWait;
    expect(compilingText(queued, 1)).toBe("Compiling…");
    expect(compilingText(queued, 5)).toBe("Waiting · 2 ahead");
  });
});
