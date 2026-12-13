import { beforeEach, describe, expect, it, vi } from "vitest";

const reportActivation = vi.fn(() => Promise.resolve());
vi.mock("@/lib/support", () => ({ reportActivation }));

const { compiled, projectOpened } = await import("@/lib/activation");
const { useEditorStore } = await import("@/store/editor");

describe("Polemic's first real step", () => {
  beforeEach(() => {
    reportActivation.mockClear();
    useEditorStore.getState().loadContent("\\documentclass{article}");
    projectOpened();
  });

  it("is not a compile of the text as it opened", () => {
    compiled();
    useEditorStore.getState().loadContent("another file");
    compiled();
    expect(reportActivation).not.toHaveBeenCalled();
  });

  it("is a compile after the text changed", () => {
    useEditorStore.getState().setContent("\\documentclass{article} Hello");
    compiled();
    expect(reportActivation).toHaveBeenCalledTimes(1);
  });

  it("starts again with another project", () => {
    useEditorStore.getState().setContent("changed");
    projectOpened();
    compiled();
    expect(reportActivation).not.toHaveBeenCalled();
  });
});
