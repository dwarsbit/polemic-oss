import { describe, expect, it } from "vitest";
import { sectionLanding, type MeasuredRow } from "./outline-drag";

/** Rows of 28px under each other: `main` (a file), then `main:1:3` (its line and level). */
const rows = (...names: string[]): MeasuredRow[] =>
  names.map((name, index) => {
    const [file, line, level] = name.split(":");
    return {
      file,
      line: line ? Number(line) : null,
      level: Number(level ?? 0),
      top: index * 28,
      height: 28,
    };
  });
const upper = (row: number) => row * 28 + 5;
const lower = (row: number) => row * 28 + 22;

describe("where a section lands", () => {
  // Main holds One (with One A and One B) and Two; the dragged section stood between them.
  const list = rows("main", "main:1:1", "main:3:2", "main:5:2", "main:9:1", "app");
  const at = (y: number, own = 4) => sectionLanding(list, { file: "main", own }, y);

  it("is before a section, or after it and its subsections", () => {
    expect(at(upper(1))).toMatchObject({
      target: { line: 1, position: "before" },
      slot: 1,
    });
    expect(at(lower(1), 5)).toMatchObject({
      target: { line: 1, position: "after" },
      slot: 4,
    });
    expect(at(lower(2))).toMatchObject({
      target: { line: 3, position: "after" },
      slot: 3,
    });
  });

  it("is nowhere new next to where it stands", () => {
    expect(at(upper(4))).toBeNull();
    expect(at(lower(3))).toBeNull();
    expect(at(lower(1))).toBeNull();
  });

  it("is at the end of another file over its name, and nowhere over its own", () => {
    expect(at(upper(5))).toEqual({ file: "app", target: null, slot: null });
    expect(at(upper(0))).toBeNull();
  });
});
