// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SymbolFinder } from "./SymbolFinder";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let page: HTMLElement;
const onPick = vi.fn();

beforeEach(() => {
  onPick.mockClear();
  page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const field = () => page.querySelector("input")!;
const rows = () =>
  [...page.querySelectorAll("[role=option] code")].map((row) => row.textContent);
const active = () => page.querySelector("[aria-selected=true] code")?.textContent;
const settled = async (check: () => void) => {
  await vi.waitFor(async () => {
    await act(async () => new Promise((done) => setTimeout(done, 20)));
    check();
  }, 10_000); // It loads what recognizes a drawing: slow on a busy CI runner.
};

function type(text: string) {
  act(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    set.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const press = (key: string) =>
  act(() => {
    field().dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  });
const button = (name: string) =>
  page.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);

/** Draws a line on the area, whose size a test page doesn't know. */
function line(...points: [number, number][]) {
  const area = page.querySelector(".sk-symbols-pad > svg")!;
  const send = (kind: string, [clientX, clientY]: [number, number]) =>
    act(() => {
      area.dispatchEvent(
        new PointerEvent(kind, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          button: 0,
          clientX,
          clientY,
        }),
      );
    });
  send("pointerdown", points[0]!);
  points.slice(1).forEach((point) => send("pointermove", point));
  send("pointerup", points.at(-1)!);
}

describe("SymbolFinder", () => {
  it("shows what it is given until someone searches, and picks with the keys", async () => {
    act(() =>
      root.render(
        <SymbolFinder onPick={onPick} packages>
          <p>Greek</p>
        </SymbolFinder>,
      ),
    );
    expect(page.textContent).toContain("Greek");
    type("sqsub");
    await settled(() => expect(rows()).toContain("\\sqsubset"));
    expect(page.textContent).not.toContain("Greek");
    expect(page.textContent).toContain("amssymb");
    const second = rows()[1];
    press("ArrowDown");
    expect(active()).toBe(second);
    press("Enter");
    expect(onPick.mock.lastCall?.[0]).toMatchObject({ command: second });
    press("Escape");
    expect(field().value).toBe("");
    expect(page.textContent).toContain("Greek");
  });

  it("finds a drawing, takes a line back and clears it", async () => {
    act(() => root.render(<SymbolFinder onPick={onPick} />));
    expect(page.querySelector(".sk-symbols-pad")).toBeNull();
    act(() => button("Draw a symbol")!.click());
    line([-60, 0], [60, 0]);
    line([0, -60], [0, 60]);
    await settled(() => expect(active()).toBe("+"));
    expect(page.textContent).toContain("Looks a bit like it");
    act(() => button("Undo the last line")!.click());
    await settled(() => expect(active()).not.toBe("+"));
    // After a pick the next line starts a new drawing.
    act(() => page.querySelector<HTMLElement>("[role=option]")!.click());
    expect(onPick).toHaveBeenCalledOnce();
    line([0, -60], [0, 60]);
    expect(page.querySelectorAll(".sk-symbols-pad > svg path")).toHaveLength(1);
    act(() => button("Clear the drawing")!.click());
    expect(rows()).toEqual([]);
    expect(page.textContent).toContain("Draw the symbol here");
  }, 30_000);

  it("says so when nothing fits", async () => {
    act(() => root.render(<SymbolFinder onPick={onPick} />));
    type("xyzzy");
    await settled(() => expect(page.textContent).toContain("Nothing found"));
    press("Enter");
    expect(onPick).not.toHaveBeenCalled();
  });
});
