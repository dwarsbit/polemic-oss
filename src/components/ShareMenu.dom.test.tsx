// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ContextMenuHost } from "@scholarkit/menu";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pdf-export", () => ({ exportPdfAs: vi.fn(async () => {}) }));

import { ShareMenu } from "@/components/ShareMenu";
import { exportPdfAs } from "@/lib/pdf-export";
import { useDialogsStore } from "@/store/dialogs";

let root: Root;
const onDraft = vi.fn();

beforeEach(async () => {
  vi.clearAllMocks();
  useDialogsStore.setState({ shareOpen: false });
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <>
        <ShareMenu onDraft={onDraft} />
        <ContextMenuHost />
      </>,
    ),
  );
  await act(async () => document.querySelector("button")!.click());
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
const pick = (label: string) =>
  act(async () =>
    items()
      .find((item) => item.textContent?.startsWith(label))!
      .click(),
  );

describe("ShareMenu", () => {
  it("lists what takes the paper out of Polemic", () => {
    expect(items().map((item) => item.textContent)).toEqual([
      "Share with people…",
      expect.stringMatching(/^Export PDF…/),
      "Draft talk or poster…",
    ]);
  });

  it("opens the Share dialog", async () => {
    await pick("Share with people…");
    expect(useDialogsStore.getState().shareOpen).toBe(true);
  });

  it("exports the PDF", async () => {
    await pick("Export PDF…");
    expect(exportPdfAs).toHaveBeenCalledOnce();
  });

  it("opens the draft dialog", async () => {
    await pick("Draft talk or poster…");
    expect(onDraft).toHaveBeenCalledOnce();
  });
});
